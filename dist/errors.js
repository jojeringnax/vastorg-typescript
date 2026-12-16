/** Base class for failures after a request has been prepared. */
export class VastorgError extends Error {
    constructor(message) {
        super(message);
        this.name = new.target.name;
    }
}
/** A response could not be obtained or read. The outcome of a write is unknown. */
export class VastorgTransportError extends VastorgError {
    aborted;
    constructor(aborted) {
        // A transport's own exception may contain the request, including its bearer key.
        super(aborted ? "Vastorg request aborted." : "Vastorg transport failed.");
        this.aborted = aborted;
    }
}
/** The server returned a response outside the v1 envelope. */
export class VastorgProtocolError extends VastorgError {
    status;
    retryAfter;
    replayed;
    constructor(status, retryAfter, replayed) {
        super(`Unexpected Vastorg response (HTTP ${status}).`);
        this.status = status;
        this.retryAfter = retryAfter;
        this.replayed = replayed;
    }
}
/** A provider error. Check shipmentId for existing bookings and retryAfter for a delay in seconds. */
export class VastorgApiError extends VastorgError {
    status;
    errorCode;
    retryAfter;
    replayed;
    // Keep free-form provider data out of routine logs and JSON.stringify.
    #errorMessage;
    #field;
    #details;
    constructor(message, status, errorCode, field, details, retryAfter, replayed) {
        super(`Vastorg returned ${errorCode} (HTTP ${status}).`);
        this.status = status;
        this.errorCode = errorCode;
        this.retryAfter = retryAfter;
        this.replayed = replayed;
        this.#errorMessage = message;
        this.#field = field;
        this.#details = details;
    }
    get errorMessage() {
        return this.#errorMessage;
    }
    get field() {
        return this.#field;
    }
    get details() {
        return this.#details;
    }
    get shipmentId() {
        const details = this.details;
        if (details &&
            typeof details === "object" &&
            "shipment_id" in details &&
            typeof details.shipment_id === "string") {
            return details.shipment_id;
        }
        return null;
    }
}
