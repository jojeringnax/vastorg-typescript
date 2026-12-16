import type { ApiResponse, Documents, PickupAvailability, Quote, Shipment, ShipmentList } from "./types.js";
export interface VastorgClientOptions {
    apiKey: string;
    /** A trusted fetch implementation for testing or custom networking. */
    fetch?: (url: string, init: RequestInit) => Promise<Response>;
}
export interface RequestOptions {
    /** Pass AbortSignal.timeout(ms) for a per-call deadline. */
    signal?: AbortSignal;
}
interface Payloads {
    shipment: Shipment;
    list: ShipmentList;
    quote: Quote;
    documents: Documents;
    pickup_availability: PickupAvailability;
}
interface RequestSpec {
    method: "GET" | "POST" | "PUT" | "DELETE";
    path: string;
    body?: object;
    idempotencyKey?: string;
}
export declare class Transport {
    #private;
    constructor({ apiKey, fetch: fetchImpl }: VastorgClientOptions);
    send<K extends keyof Payloads>(kind: K, spec: RequestSpec, options?: RequestOptions): Promise<ApiResponse<Payloads[K]>>;
}
export {};
