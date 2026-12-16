/** Known inputs are strict. Response values can grow within API v1. */
type OpenEnum<T extends string> = T | (string & {});
export type Carrier = "fedex" | "dhl" | "chronopost";
export type PickupType = "collection" | "dropoff" | "later";
export type ShipmentStatus = "awaiting_payment" | "paid" | "label_created" | "awaiting_pickup" | "label_failed" | "voided" | "deleted";
export interface Location {
    /** ISO 3166-1 alpha-2. */
    country: string;
    city: string;
    postal_code?: string;
    state?: string;
}
export interface Address extends Location {
    name: string;
    company?: string;
    street1: string;
    street2?: string;
    street3?: string;
    postal_code: string;
    phone: string;
    email: string;
    eori?: string;
}
export interface Item {
    type: "still_red" | "still_white" | "still_rose" | "sparkling" | "champagne" | "cider" | "non_alcoholic";
    bottles: number;
    format?: "75cl" | "magnum" | "3l";
    /** Alcohol by volume as a percentage. */
    abv: number;
    /** Declared value of the entire line in euros. */
    value_eur: number;
    description?: string;
}
export interface Package {
    length_cm: number;
    width_cm: number;
    height_cm: number;
    /** Gross weight of each package. */
    weight_kg: number;
    quantity: number;
}
export type Packaging = {
    type: "own_cartons";
    cartons?: number;
} | {
    type: "own_packages";
    packages: readonly Package[];
} | {
    type: "vastorg_cartons";
};
/** Date (YYYY-MM-DD) and times (HH:mm), all in Europe/Paris. */
export interface PickupWindow {
    date: string;
    ready_time: string;
    close_time: string;
    instructions?: string;
}
export type Pickup = ({
    type: "collection";
} & PickupWindow) | {
    type: "dropoff" | "later";
};
export type Service = {
    carrier: Carrier;
    service_code: string;
    account_kind?: string;
    mode?: never;
} | {
    mode: "cheapest";
    max_transit_days?: number;
    carrier?: never;
    service_code?: never;
    account_kind?: never;
};
interface ShipmentDetails {
    recipient_type: "individual" | "business";
    items: readonly Item[];
    packaging: Packaging;
    insurance: boolean;
    ddp?: boolean;
    excise_managed?: boolean;
    export_reason?: "commercial" | "sample" | "gift";
}
export interface RateRequest extends ShipmentDetails {
    origin: Location;
    destination: Location;
    pickup_type?: PickupType;
    max_transit_days?: number;
}
export interface ShipmentRequest extends ShipmentDetails {
    shipper: Address;
    recipient: Address;
    export_regime?: "duty_paid" | "duty_suspended";
    excise_acknowledged?: boolean;
    champagne_certificate?: "pledge";
    service: Service;
    /** Decline booking if the recomputed total exceeds this many euros, including VAT. */
    max_price_ttc?: number;
    pickup: Pickup;
    accepted_terms_version: string;
    notification_email?: string;
}
export interface CancelRequest {
    reason?: string;
}
export interface ShipmentFilters {
    /** From 1 to 100. Defaults to 20 on the server. */
    limit?: number;
    cursor?: string;
    /** Inclusive ISO 8601 timestamp with offset. */
    created_after?: string;
    /** Exclusive ISO 8601 timestamp with offset. */
    created_before?: string;
    status?: ShipmentStatus;
}
export type PickupQuery = {
    carrier: "dhl";
    postal_code: string;
} | {
    carrier: "fedex";
    postal_code: string;
    service_code: string;
    destination_country: string;
};
export interface Price {
    currency: string;
    transport: number;
    insurance: number;
    packing: number;
    broker_fee: number;
    excise_duty: number;
    excise_fee: number;
    ddp_duties: number;
    ddp_fee: number;
    subtotal_ht: number;
    vat: number;
    total_ttc: number;
}
export interface QuotedService {
    carrier: OpenEnum<Carrier>;
    service_code: string;
    account_kind: string | null;
}
export interface QuoteOption extends QuotedService {
    carrier_name: string;
    service_name: string;
    transit_days: number | null;
    dropoff: boolean;
    pickup_types: OpenEnum<PickupType>[];
    ddp_priced: boolean;
    price: Price;
}
export interface Quote {
    object: "quote";
    quoted_at: string;
    estimated: boolean;
    /** @deprecated Retained by Vastorg for compatibility. */
    pricing_tier: OpenEnum<"standard" | "member">;
    options: QuoteOption[];
    cheapest: QuotedService | null;
    unavailable_carriers: {
        carrier: OpenEnum<Carrier>;
        reason: OpenEnum<"address_not_served" | "temporarily_unavailable">;
    }[];
}
export interface ShipmentPickup {
    type: OpenEnum<PickupType> | null;
    status: OpenEnum<"requested" | "scheduled" | "failed" | "cancelled"> | null;
    date: string | null;
    ready_time: string | null;
    close_time: string | null;
    confirmation: string | null;
}
export interface Tracking {
    status: OpenEnum<"created" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "exception" | "unknown"> | null;
    detail: string | null;
    estimated_delivery: string | null;
    delivered_on: string | null;
    checked_at: string | null;
}
export interface Shipment extends QuotedService {
    object: "shipment";
    id: string;
    reference: string;
    status: OpenEnum<ShipmentStatus>;
    test: boolean;
    service_name: string | null;
    dropoff: boolean;
    tracking_number: string | null;
    tracking_url: string | null;
    tracking: Tracking;
    ddp: boolean;
    ddp_priced: boolean;
    price: Price;
    pickup: ShipmentPickup;
    documents_ready: boolean;
    cancellation: {
        requested: OpenEnum<"cancel" | "delete"> | null;
        requested_at: string | null;
    };
    created_at: string;
}
export interface ShipmentList {
    object: "list";
    data: Shipment[];
    has_more: boolean;
    next_cursor: string | null;
}
/** Signed URLs expire after one hour. Fetch them without API credentials. */
export interface Documents {
    object: "documents";
    shipment_id: string;
    expires_at: string;
    label: string;
    commercial_invoice: string | null;
    packing_list: string | null;
}
export interface PickupAvailability {
    object: "pickup_availability";
    carrier: OpenEnum<"fedex" | "dhl">;
    dates: string[];
    courier_window: {
        opens: string;
        closes: string;
        min_overlap_minutes: number;
    } | null;
    slots: {
        date: string | null;
        available: boolean;
        cut_off_time: string | null;
        default_ready_time: string | null;
    }[];
}
export interface ApiResponse<T> {
    readonly data: T;
    readonly status: number;
    readonly replayed: boolean;
    readonly location: string | null;
}
export {};
