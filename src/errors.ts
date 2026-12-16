export type ErrorCode =
  | "invalid_json"
  | "invalid_request"
  | "payload_too_large"
  | "idempotency_key_required"
  | "idempotency_key_reused"
  | "idempotency_request_in_progress"
  | "terms_version_mismatch"
  | "missing_api_key"
  | "invalid_api_key"
  | "account_not_on_monthly_billing"
  | "account_not_eligible"
  | "endpoint_not_found"
  | "method_not_allowed"
  | "api_disabled"
  | "service_unavailable"
  | "rate_limited"
  | "internal_error"
  | "destination_unavailable"
  | "carrier_disabled"
  | "excise_ack_required"
  | "declared_value_over_cap"
  | "date_out_of_range"
  | "weekend_not_bookable"
  | "holiday_not_bookable"
  | "cartons_not_delivered"
  | "window_out_of_range"
  | "pickup_type_not_supported"
  | "ddp_not_available"
  | "export_regime_required"
  | "invoice_required"
  | "service_not_offered"
  | "no_service_available"
  | "destination_not_served"
  | "carrier_unavailable"
  | "carrier_error"
  | "price_changed"
  | "settlement_refused"
  | "fulfilment_error"
  | "not_found"
  | "documents_not_ready"
  | "documents_unavailable"
  | "not_cancellable"
  | "lifecycle_request_pending"
  | "pickup_managed_with_label"
  | "no_pickup"
  | "pickup_already_scheduled"
  | "label_not_ready"
  | "shipment_not_active"
  | "parcel_in_transit"
  | "collection_supplement_unpaid"
  | "duties_unpaid"
  | (string & {});

/** Base class for failures after a request has been prepared. */
export class VastorgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** A response could not be obtained or read. The outcome of a write is unknown. */
export class VastorgTransportError extends VastorgError {
  constructor(public readonly aborted: boolean) {
    // A transport's own exception may contain the request, including its bearer key.
    super(aborted ? "Vastorg request aborted." : "Vastorg transport failed.");
  }
}

/** The server returned a response outside the v1 envelope. */
export class VastorgProtocolError extends VastorgError {
  constructor(
    public readonly status: number,
    public readonly retryAfter: number | null,
    public readonly replayed: boolean,
  ) {
    super(`Unexpected Vastorg response (HTTP ${status}).`);
  }
}

/** A provider error. Check shipmentId for existing bookings and retryAfter for a delay in seconds. */
export class VastorgApiError extends VastorgError {
  // Keep free-form provider data out of routine logs and JSON.stringify.
  readonly #errorMessage: string;
  readonly #field: string | null;
  readonly #details: unknown;

  constructor(
    message: string,
    public readonly status: number,
    public readonly errorCode: ErrorCode,
    field: string | null,
    details: unknown,
    public readonly retryAfter: number | null,
    public readonly replayed: boolean,
  ) {
    super(`Vastorg returned ${errorCode} (HTTP ${status}).`);
    this.#errorMessage = message;
    this.#field = field;
    this.#details = details;
  }

  get errorMessage(): string {
    return this.#errorMessage;
  }
  get field(): string | null {
    return this.#field;
  }
  get details(): unknown {
    return this.#details;
  }

  get shipmentId(): string | null {
    const details = this.details;
    if (
      details &&
      typeof details === "object" &&
      "shipment_id" in details &&
      typeof details.shipment_id === "string"
    ) {
      return details.shipment_id;
    }
    return null;
  }
}
