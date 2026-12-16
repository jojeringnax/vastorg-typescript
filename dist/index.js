import { Transport } from "./transport.js";
export * from "./errors.js";
function shipmentPath(id) {
    if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
        throw new TypeError("Use the shipment UUID as the id.");
    }
    return "/shipments/" + id;
}
function query(params) {
    const values = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined)
            values.set(key, String(value));
    }
    return values.size ? "?" + values.toString() : "";
}
class Rates {
    transport;
    constructor(transport) {
        this.transport = transport;
    }
    /** Fetch current prices. The chosen service is rated again at booking. */
    async quote(request, options) {
        return (await this.transport.send("quote", { method: "POST", path: "/rates", body: request }, options))
            .data;
    }
}
class Shipments {
    transport;
    constructor(transport) {
        this.transport = transport;
    }
    /** Reuse the same key and payload when retrying the same booking. */
    async book(request, idempotencyKey, options) {
        return (await this.bookWithMetadata(request, idempotencyKey, options)).data;
    }
    /** Also return the HTTP status, replay flag and Location header. */
    async bookWithMetadata(request, idempotencyKey, options) {
        if (typeof idempotencyKey !== "string" || !/^[!-~]{1,255}$/.test(idempotencyKey)) {
            throw new TypeError("Use 1 to 255 visible ASCII characters for the idempotency key.");
        }
        return this.transport.send("shipment", {
            method: "POST",
            path: "/shipments",
            body: request,
            idempotencyKey,
        }, options);
    }
    async get(id, options) {
        return (await this.transport.send("shipment", { method: "GET", path: shipmentPath(id) }, options)).data;
    }
    /** Fetch one page. Pass its next_cursor as cursor to request the next page. */
    async list(filters = {}, options) {
        const { limit } = filters;
        if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 100)) {
            throw new RangeError("Use a page limit between 1 and 100.");
        }
        return (await this.transport.send("list", { method: "GET", path: "/shipments" + query(filters) }, options)).data;
    }
    async documents(id, options) {
        return (await this.transport.send("documents", {
            method: "GET",
            path: shipmentPath(id) + "/documents",
        }, options)).data;
    }
    /** Check status and cancellation.requested on the returned shipment for the outcome. */
    async requestCancellation(id, request = {}, options) {
        return (await this.transport.send("shipment", {
            method: "POST",
            path: shipmentPath(id) + "/cancel",
            body: request,
        }, options)).data;
    }
}
class Pickups {
    transport;
    constructor(transport) {
        this.transport = transport;
    }
    async availability(params, options) {
        return (await this.transport.send("pickup_availability", {
            method: "GET",
            path: "/pickup-availability" + query(params),
        }, options)).data;
    }
    async book(id, window, options) {
        return (await this.transport.send("shipment", {
            method: "POST",
            path: shipmentPath(id) + "/pickup",
            body: window,
        }, options)).data;
    }
    async move(id, window, options) {
        return (await this.transport.send("shipment", {
            method: "PUT",
            path: shipmentPath(id) + "/pickup",
            body: window,
        }, options)).data;
    }
    /** Cancel only the collection. */
    async cancel(id, options) {
        return (await this.transport.send("shipment", {
            method: "DELETE",
            path: shipmentPath(id) + "/pickup",
        }, options)).data;
    }
}
export class VastorgClient {
    rates;
    shipments;
    pickups;
    constructor(options) {
        const transport = new Transport(options);
        this.rates = new Rates(transport);
        this.shipments = new Shipments(transport);
        this.pickups = new Pickups(transport);
    }
}
