import { VastorgApiError, VastorgProtocolError, VastorgTransportError } from "./errors.js";
function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
// Check the resource envelope. Keep new fields and enum values from the API.
function matches(kind, value) {
    if (!isObject(value) || value.object !== kind)
        return false;
    switch (kind) {
        case "shipment":
            return typeof value.id === "string" && value.id !== "";
        case "documents":
            return typeof value.shipment_id === "string" && typeof value.label === "string";
        case "list":
            return (Array.isArray(value.data) &&
                value.data.every((item) => matches("shipment", item)) &&
                typeof value.has_more === "boolean" &&
                (value.next_cursor === null || typeof value.next_cursor === "string"));
        case "pickup_availability":
            return Array.isArray(value.dates);
        case "quote":
            return Array.isArray(value.options);
        default:
            return false;
    }
}
function encodeBody(body) {
    if (!isObject(body))
        throw new TypeError("Expected a JSON request object.");
    let encoded;
    try {
        encoded = JSON.stringify(body, (_, value) => {
            if (typeof value === "number" && !Number.isFinite(value))
                throw new TypeError();
            return value;
        });
    }
    catch {
        throw new TypeError("Expected a JSON request with finite numbers and no circular references.");
    }
    if (!encoded?.startsWith("{"))
        throw new TypeError("Expected a JSON request object.");
    if (new TextEncoder().encode(encoded).byteLength > 65536) {
        throw new RangeError("Vastorg accepts request bodies up to 64 KiB.");
    }
    return encoded;
}
function retrySeconds(headers) {
    const value = headers.get("Retry-After");
    return value !== null && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}
export class Transport {
    #apiKey;
    #fetch;
    constructor({ apiKey, fetch: fetchImpl = globalThis.fetch }) {
        if (typeof apiKey !== "string" || !/^[!-~]+$/.test(apiKey)) {
            throw new TypeError("Provide a non-empty Vastorg API key without whitespace.");
        }
        this.#apiKey = apiKey;
        this.#fetch = fetchImpl;
    }
    async send(kind, spec, options) {
        const headers = new Headers({ Accept: "application/json", Authorization: "Bearer " + this.#apiKey });
        const init = { method: spec.method, headers, redirect: "error" };
        if (options?.signal)
            init.signal = options.signal;
        if (spec.method === "POST" || spec.method === "PUT") {
            if (spec.body === undefined)
                throw new TypeError("Expected a JSON request object.");
            init.body = encodeBody(spec.body);
            headers.set("Content-Type", "application/json");
        }
        if (spec.idempotencyKey !== undefined)
            headers.set("Idempotency-Key", spec.idempotencyKey);
        let response;
        let text;
        try {
            options?.signal?.throwIfAborted();
            response = await this.#fetch("https://www.vastorg.com/api/v1" + spec.path, init);
            text = await response.text();
        }
        catch {
            throw new VastorgTransportError(options?.signal?.aborted === true);
        }
        const { status } = response;
        const retryAfter = retrySeconds(response.headers);
        const replayed = response.headers.get("Idempotent-Replayed")?.toLowerCase() === "true";
        let payload;
        try {
            // A server error might echo the submitted credential.
            payload = response.ok
                ? JSON.parse(text)
                : JSON.parse(text, (key, value) => {
                    if (key.includes(this.#apiKey))
                        throw new TypeError();
                    return typeof value === "string" ? value.replaceAll(this.#apiKey, "[REDACTED]") : value;
                });
        }
        catch {
            throw new VastorgProtocolError(status, retryAfter, replayed);
        }
        if (!response.ok) {
            const error = isObject(payload) ? payload.error : null;
            if (!isObject(error) ||
                typeof error.code !== "string" ||
                !/^[a-zA-Z0-9._-]+$/.test(error.code) ||
                typeof error.message !== "string") {
                throw new VastorgProtocolError(status, retryAfter, replayed);
            }
            throw new VastorgApiError(error.message, status, error.code, typeof error.field === "string" ? error.field : null, error.details ?? null, retryAfter, replayed);
        }
        if (!matches(kind, payload))
            throw new VastorgProtocolError(status, retryAfter, replayed);
        return { data: payload, status, replayed, location: response.headers.get("Location") };
    }
}
