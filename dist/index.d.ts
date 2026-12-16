import type { ApiResponse, CancelRequest, Documents, PickupAvailability, PickupQuery, PickupWindow, Quote, RateRequest, Shipment, ShipmentFilters, ShipmentList, ShipmentRequest } from "./types.js";
import { Transport, type RequestOptions, type VastorgClientOptions } from "./transport.js";
export type * from "./types.js";
export type { RequestOptions, VastorgClientOptions } from "./transport.js";
export * from "./errors.js";
declare class Rates {
    private readonly transport;
    constructor(transport: Transport);
    /** Fetch current prices. The chosen service is rated again at booking. */
    quote(request: RateRequest, options?: RequestOptions): Promise<Quote>;
}
declare class Shipments {
    private readonly transport;
    constructor(transport: Transport);
    /** Reuse the same key and payload when retrying the same booking. */
    book(request: ShipmentRequest, idempotencyKey: string, options?: RequestOptions): Promise<Shipment>;
    /** Also return the HTTP status, replay flag and Location header. */
    bookWithMetadata(request: ShipmentRequest, idempotencyKey: string, options?: RequestOptions): Promise<ApiResponse<Shipment>>;
    get(id: string, options?: RequestOptions): Promise<Shipment>;
    /** Fetch one page. Pass its next_cursor as cursor to request the next page. */
    list(filters?: ShipmentFilters, options?: RequestOptions): Promise<ShipmentList>;
    documents(id: string, options?: RequestOptions): Promise<Documents>;
    /** Check status and cancellation.requested on the returned shipment for the outcome. */
    requestCancellation(id: string, request?: CancelRequest, options?: RequestOptions): Promise<Shipment>;
}
declare class Pickups {
    private readonly transport;
    constructor(transport: Transport);
    availability(params: PickupQuery, options?: RequestOptions): Promise<PickupAvailability>;
    book(id: string, window: PickupWindow, options?: RequestOptions): Promise<Shipment>;
    move(id: string, window: PickupWindow, options?: RequestOptions): Promise<Shipment>;
    /** Cancel only the collection. */
    cancel(id: string, options?: RequestOptions): Promise<Shipment>;
}
export declare class VastorgClient {
    readonly rates: Rates;
    readonly shipments: Shipments;
    readonly pickups: Pickups;
    constructor(options: VastorgClientOptions);
}
