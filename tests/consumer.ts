import {
  VastorgClient,
  VastorgApiError,
  type RateRequest,
  type ShipmentRequest,
  type Shipment,
  type PickupWindow,
  type Documents,
} from "@jojeringnax/vastorg-typescript";

const client = new VastorgClient({
  apiKey: "vst_test_offline",
  fetch: async (_url, _init) => Response.json({ object: "quote", options: [] }),
});

const goods = {
  recipient_type: "individual",
  items: [{ type: "still_red", bottles: 6, abv: 13.5, value_eur: 180, description: "Château" }],
  insurance: true,
  packaging: {
    type: "own_packages",
    packages: [{ quantity: 1, weight_kg: 8, length_cm: 40, width_cm: 30, height_cm: 25 }],
  },
} as const;
const rate: RateRequest = {
  ...goods,
  origin: { city: "Pauillac", country: "FR" },
  destination: { city: "Nice", country: "FR" },
};
const order: ShipmentRequest = {
  ...goods,
  accepted_terms_version: "2026-10",
  service: { carrier: "dhl", service_code: "EXPRESS" },
  pickup: { type: "later" },
  shipper: {
    city: "Pauillac",
    country: "FR",
    postal_code: "33250",
    street1: "2 Rue A",
    name: "Sender",
    phone: "+33556000000",
    email: "a@example.org",
  },
  recipient: {
    city: "Nice",
    country: "FR",
    postal_code: "06000",
    street1: "4 Rue B",
    name: "Buyer",
    phone: "+33456000000",
    email: "b@example.org",
  },
};

const quote = await client.rates.quote(rate, { signal: AbortSignal.timeout(6000) });
const total: number | undefined = quote.options[0]?.price.total_ttc;
const shipment: Shipment = await client.shipments.book(order, "order-1");
const { data, replayed } = await client.shipments.bookWithMetadata(order, "order-1");
const page = await client.shipments.list({ limit: 10, status: "label_created" });
const dates = await client.pickups.availability({ carrier: "dhl", postal_code: "33250" });
const window: PickupWindow = { date: "2027-01-21", ready_time: "09:00", close_time: "11:00" };
const pickup: Shipment = await client.pickups.book(shipment.id, window);
const files: Documents = await client.shipments.documents(shipment.id);
if (files.commercial_invoice) new URL(files.commercial_invoice);

try {
  await client.shipments.requestCancellation(shipment.id);
} catch (error) {
  if (error instanceof VastorgApiError) {
    const delay: number | null = error.retryAfter;
    const id: string | null = error.shipmentId;
  }
}

// @ts-expect-error Every shipment booking requires a caller-owned idempotency key.
await client.shipments.book(order);
// @ts-expect-error FedEx needs a service code and destination country.
await client.pickups.availability({ carrier: "fedex", postal_code: "33250" });
// @ts-expect-error Collection requires the window.
await client.shipments.book({ ...order, pickup: { type: "collection" } }, "order-2");
// @ts-expect-error Package details are mandatory for own_packages.
await client.rates.quote({ ...rate, packaging: { type: "own_packages" } });
await client.shipments.book(
  // @ts-expect-error Choose a quoted service or cheapest mode.
  { ...order, service: { carrier: "dhl", service_code: "DHL", mode: "cheapest" } },
  "order-3",
);
