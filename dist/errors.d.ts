export type ErrorCode = "invalid_json" | "invalid_request" | "payload_too_large" | "idempotency_key_required" | "idempotency_key_reused" | "idempotency_request_in_progress" | "terms_version_mismatch" | "missing_api_key" | "invalid_api_key" | "account_not_on_monthly_billing" | "account_not_eligible" | "endpoint_not_found" | "method_not_allowed" | "api_disabled" | "service_unavailable" | "rate_limited" | "internal_error" | "destination_unavailable" | "carrier_disabled" | "excise_ack_required" | "declared_value_over_cap" | "date_out_of_range" | "weekend_not_bookable" | "holiday_not_bookable" | "cartons_not_delivered" | "window_out_of_range" | "pickup_type_not_supported" | "ddp_not_available" | "export_regime_required" | "invoice_required" | "service_not_offered" | "no_service_available" | "destination_not_served" | "carrier_unavailable" | "carrier_error" | "price_changed" | "settlement_refused" | "fulfilment_error" | "not_found" | "documents_not_ready" | "documents_unavailable" | "not_cancellable" | "lifecycle_request_pending" | "pickup_managed_with_label" | "no_pickup" | "pickup_already_scheduled" | "label_not_ready" | "shipment_not_active" | "parcel_in_transit" | "collection_supplement_unpaid" | "duties_unpaid" | (string & {});
/** Base class for failures after a request has been prepared. */
export declare class VastorgError extends Error {
    constructor(message: string);
}
/** A response could not be obtained or read. The outcome of a write is unknown. */
export declare class VastorgTransportError extends VastorgError {
    readonly aborted: boolean;
    constructor(aborted: boolean);
}
/** The server returned a response outside the v1 envelope. */
export declare class VastorgProtocolError extends VastorgError {
    readonly status: number;
    readonly retryAfter: number | null;
    readonly replayed: boolean;
    constructor(status: number, retryAfter: number | null, replayed: boolean);
}
/** A provider error. Check shipmentId for existing bookings and retryAfter for a delay in seconds. */
export declare class VastorgApiError extends VastorgError {
    #private;
    readonly status: number;
    readonly errorCode: ErrorCode;
    readonly retryAfter: number | null;
    readonly replayed: boolean;
    constructor(message: string, status: number, errorCode: ErrorCode, field: string | null, details: unknown, retryAfter: number | null, replayed: boolean);
    get errorMessage(): string;
    get field(): string | null;
    get details(): unknown;
    get shipmentId(): string | null;
}
