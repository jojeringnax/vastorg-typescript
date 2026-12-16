import type {
  ApiResponse,
  CancelRequest,
  Documents,
  PickupAvailability,
  PickupQuery,
  PickupWindow,
  Quote,
  RateRequest,
  Shipment,
  ShipmentFilters,
  ShipmentList,
  ShipmentRequest,
} from "./types.js";
import { Transport, type RequestOptions, type VastorgClientOptions } from "./transport.js";

export type * from "./types.js";
export type { RequestOptions, VastorgClientOptions } from "./transport.js";
export * from "./errors.js";

function shipmentPath(id: string): string {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    throw new TypeError("Use the shipment UUID as the id.");
  }
  return "/shipments/" + id;
}

function query(params: ShipmentFilters | PickupQuery): string {
  const values = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) values.set(key, String(value));
  }
  return values.size ? "?" + values.toString() : "";
}

class Rates {
  constructor(private readonly transport: Transport) {}

  /** Fetch current prices. The chosen service is rated again at booking. */
  async quote(request: RateRequest, options?: RequestOptions): Promise<Quote> {
    return (await this.transport.send("quote", { method: "POST", path: "/rates", body: request }, options))
      .data;
  }
}

class Shipments {
  constructor(private readonly transport: Transport) {}

  /** Reuse the same key and payload when retrying the same booking. */
  async book(request: ShipmentRequest, idempotencyKey: string, options?: RequestOptions): Promise<Shipment> {
    return (await this.bookWithMetadata(request, idempotencyKey, options)).data;
  }

  /** Also return the HTTP status, replay flag and Location header. */
  async bookWithMetadata(
    request: ShipmentRequest,
    idempotencyKey: string,
    options?: RequestOptions,
  ): Promise<ApiResponse<Shipment>> {
    if (typeof idempotencyKey !== "string" || !/^[!-~]{1,255}$/.test(idempotencyKey)) {
      throw new TypeError("Use 1 to 255 visible ASCII characters for the idempotency key.");
    }
    return this.transport.send(
      "shipment",
      {
        method: "POST",
        path: "/shipments",
        body: request,
        idempotencyKey,
      },
      options,
    );
  }

  async get(id: string, options?: RequestOptions): Promise<Shipment> {
    return (await this.transport.send("shipment", { method: "GET", path: shipmentPath(id) }, options)).data;
  }

  /** Fetch one page. Pass its next_cursor as cursor to request the next page. */
  async list(filters: ShipmentFilters = {}, options?: RequestOptions): Promise<ShipmentList> {
    const { limit } = filters;
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 100)) {
      throw new RangeError("Use a page limit between 1 and 100.");
    }
    return (
      await this.transport.send("list", { method: "GET", path: "/shipments" + query(filters) }, options)
    ).data;
  }

  async documents(id: string, options?: RequestOptions): Promise<Documents> {
    return (
      await this.transport.send(
        "documents",
        {
          method: "GET",
          path: shipmentPath(id) + "/documents",
        },
        options,
      )
    ).data;
  }

  /** Check status and cancellation.requested on the returned shipment for the outcome. */
  async requestCancellation(
    id: string,
    request: CancelRequest = {},
    options?: RequestOptions,
  ): Promise<Shipment> {
    return (
      await this.transport.send(
        "shipment",
        {
          method: "POST",
          path: shipmentPath(id) + "/cancel",
          body: request,
        },
        options,
      )
    ).data;
  }
}

class Pickups {
  constructor(private readonly transport: Transport) {}

  async availability(params: PickupQuery, options?: RequestOptions): Promise<PickupAvailability> {
    return (
      await this.transport.send(
        "pickup_availability",
        {
          method: "GET",
          path: "/pickup-availability" + query(params),
        },
        options,
      )
    ).data;
  }

  async book(id: string, window: PickupWindow, options?: RequestOptions): Promise<Shipment> {
    return (
      await this.transport.send(
        "shipment",
        {
          method: "POST",
          path: shipmentPath(id) + "/pickup",
          body: window,
        },
        options,
      )
    ).data;
  }

  async move(id: string, window: PickupWindow, options?: RequestOptions): Promise<Shipment> {
    return (
      await this.transport.send(
        "shipment",
        {
          method: "PUT",
          path: shipmentPath(id) + "/pickup",
          body: window,
        },
        options,
      )
    ).data;
  }

  /** Cancel only the collection. */
  async cancel(id: string, options?: RequestOptions): Promise<Shipment> {
    return (
      await this.transport.send(
        "shipment",
        {
          method: "DELETE",
          path: shipmentPath(id) + "/pickup",
        },
        options,
      )
    ).data;
  }
}

export class VastorgClient {
  readonly rates: Rates;
  readonly shipments: Shipments;
  readonly pickups: Pickups;

  constructor(options: VastorgClientOptions) {
    const transport = new Transport(options);
    this.rates = new Rates(transport);
    this.shipments = new Shipments(transport);
    this.pickups = new Pickups(transport);
  }
}
