# Vastorg TypeScript SDK

A server-side ESM client for the [Vastorg v1 shipping API](https://www.vastorg.com/en/docs/api/v1). It uses native `fetch`, has no runtime dependencies, and includes TypeScript declarations. Use it with Node.js 20+ or Bun 1.4+.

## Install from a GitHub tag

Choose the command for your package manager. Each tag includes the compiled JS and types.

```sh
npm install "github:jojeringnax/vastorg-typescript#v0.1.0"
```

```sh
bun add "github:jojeringnax/vastorg-typescript#v0.1.0"
```

## Get a quote

Set `VASTORG_API_KEY` in the server environment. A test key produces specimen labels without billing. A live key can book real shipments. Keep credentials out of browser bundles and logs.

```ts
import { VastorgClient } from "@jojeringnax/vastorg-typescript";

const apiKey = process.env.VASTORG_API_KEY;
if (!apiKey) throw new Error("Set VASTORG_API_KEY");
const client = new VastorgClient({ apiKey });

const goods = {
  recipient_type: "individual",
  items: [{ type: "still_red", bottles: 6, abv: 13.5, value_eur: 180 }],
  packaging: { type: "own_cartons" },
  insurance: true,
} as const;
const origin = { country: "FR", city: "Pauillac", postal_code: "33250" };
const destination = { country: "FR", city: "Nice", postal_code: "06000" };

const quote = await client.rates.quote({
  ...goods, origin, destination, pickup_type: "later",
});
for (const option of quote.options) {
  console.log(option.service_name, option.price.total_ttc, option.price.currency);
}
```

Use the [request types](src/types.ts) for field names and units. For example, `value_eur` covers the whole line of bottles. Each operation takes an optional final `{ signal }` argument for cancellation or a deadline such as `{ signal: AbortSignal.timeout(30_000) }`.

## Book once and recover safely

The following example continues with the client and data above. Persist a unique idempotency key and the exact request **before** the first booking attempt. Supply the terms version your account has accepted. The API rates the shipment again when booking, so pass `max_price_ttc` to enforce a price ceiling in euros.

```ts
import type { ShipmentRequest } from "@jojeringnax/vastorg-typescript";

function prepareBooking(termsVersion: string, ceiling: number): ShipmentRequest {
  return {
    ...goods,
    shipper: {
      ...origin, name: "Alex Martin", street1: "2 Rue A",
      phone: "+33556000000", email: "sender@example.org",
    },
    recipient: {
      ...destination, name: "Sam Petit", street1: "4 Rue B",
      phone: "+33456000000", email: "buyer@example.org",
    },
    accepted_terms_version: termsVersion,
    service: { mode: "cheapest" },
    max_price_ttc: ceiling,
    pickup: { type: "later" },
  };
}

async function bookSavedOrder(request: ShipmentRequest, idempotencyKey: string) {
  const { data: shipment, replayed } =
    await client.shipments.bookWithMetadata(request, idempotencyKey);
  return { id: shipment.id, status: shipment.status, replayed };
}
```

Use `client.shipments.book(request, idempotencyKey)` for the shipment alone. A retry must reuse the same API key, idempotency key and body. A timeout or HTTP 500 may leave an existing booking. Inspect `shipmentId` and the [provider recovery instructions](https://www.vastorg.com/docs/api/v1/vastorg-api-v1-guide.pdf) before deciding whether to retry. The SDK makes one attempt per call.

## Read and update shipments

Use the shipment UUID as `id`. Each key can access only its own bookings. The SDK preserves API field names, checks the response envelope and allows new response fields and enum values.

| Call | Result |
| --- | --- |
| `client.shipments.get(id)` | Shipment with tracking, pickup and cancellation state. Poll about hourly to follow tracking. |
| `client.shipments.list({ limit: 20 })` | One page of shipments. Pass `next_cursor` as `cursor` while `has_more` is true. |
| `client.shipments.documents(id)` | Signed PDF links once `documents_ready` is true. Fetch these URLs without the API key. They expire after an hour. |
| `client.shipments.requestCancellation(id, { reason: "Duplicate" })` | Updated shipment. Approval can be pending. Check `cancellation.requested` and `status`. The reason is optional. |
| `client.pickups.availability({ carrier: "dhl", postal_code: "33250" })` | Pickup dates at the French origin. For FedEx, also supply `service_code` and `destination_country`. |
| `client.pickups.book(id, window)` | Shipment with the new collection. |
| `client.pickups.move(id, window)` | Updated shipment. On failure check the shipment again, as the original collection may have been cancelled. |
| `client.pickups.cancel(id)` | Shipment after cancelling just the collection. |

Separate pickup calls support FedEx and DHL. Use Paris time for the `window` object, for example `{ date: "2027-01-21", ready_time: "09:00", close_time: "13:00" }`.

## Handle errors

```ts
import { VastorgApiError } from "@jojeringnax/vastorg-typescript";

async function loadDocuments(id: string) {
  try {
    return await client.shipments.documents(id);
  } catch (error) {
    if (error instanceof VastorgApiError && error.errorCode === "documents_not_ready") {
      if (error.retryAfter === null) return { checkShipment: true };
      return { waitSeconds: error.retryAfter };
    }
    throw error;
  }
}
```

When `checkShipment` is true, follow the shipment via `client.shipments.get(id)` and wait for `documents_ready` before requesting links again.

`VastorgApiError` exposes `status`, `errorCode`, `errorMessage`, `field`, `details`, `shipmentId`, `replayed` and `retryAfter` in seconds. A null delay means the server supplied no retry time. Keep error details private. `VastorgTransportError` covers network failures and aborts. `VastorgProtocolError` indicates an unexpected response. All three extend `VastorgError`. Invalid local arguments can raise `TypeError` or `RangeError`.

## Test and contribute

Inject a trusted `fetch` function as `new VastorgClient({ apiKey, fetch: mockFetch })` to return synthetic responses. The [offline tests](tests/client.test.js) exercise all ten [OpenAPI operations](https://www.vastorg.com/docs/api/v1/openapi.json).

Run `npm ci`, `npm run check` and `bun test`. Commit the rebuilt `dist/` alongside source changes so both runtimes can install directly from Git.
