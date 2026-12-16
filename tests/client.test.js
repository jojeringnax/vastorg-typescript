import assert from "node:assert/strict";
import { test } from "node:test";
import { inspect } from "node:util";
import {
  VastorgClient,
  VastorgApiError,
  VastorgError,
  VastorgProtocolError,
  VastorgTransportError,
} from "@jojeringnax/vastorg-typescript";

const apiKey = "vst_test_offline";
const id = "688a5aad-d364-495e-9ea1-a9cd991a683e";
const base = "https://www.vastorg.com/api/v1";
const shipment = { object: "shipment", id, status: "new_status", extra: true };
const docs = { object: "documents", shipment_id: id, label: "https://files.example/label?token=a%2Bb" };
const page = { object: "list", data: [shipment], has_more: true, next_cursor: "a+b=/&" };
const quote = { object: "quote", options: [], cheapest: null };
const availability = { object: "pickup_availability", dates: [] };
const window = { date: "2027-04-15", ready_time: "09:00", close_time: "13:00" };
const goods = {
  recipient_type: "individual",
  items: [{ type: "still_red", bottles: 6, abv: 13.5, value_eur: 180, description: "Château" }],
  insurance: false,
  packaging: { type: "own_cartons" },
};
const rate = {
  ...goods,
  origin: { city: "Pauillac", postal_code: "33250", country: "FR" },
  destination: { city: "Nice", postal_code: "06000", country: "FR" },
};
const booking = {
  ...goods,
  accepted_terms_version: "2026-10",
  service: { mode: "cheapest" },
  pickup: { type: "later" },
  shipper: {
    ...rate.origin,
    street1: "2 Rue A",
    name: "Sender",
    phone: "+33556000000",
    email: "a@example.org",
  },
  recipient: {
    ...rate.destination,
    street1: "4 Rue B",
    name: "Buyer",
    phone: "+33456000000",
    email: "b@example.org",
  },
};

function mock(response) {
  const calls = [];
  const client = new VastorgClient({
    apiKey,
    fetch: async (url, init) => {
      calls.push({ url, ...init });
      return response;
    },
  });
  return { client, calls };
}

const fedex = { carrier: "fedex", postal_code: "33250", service_code: "EXPRESS", destination_country: "US" };

for (const [name, run, method, path, body, status, result] of [
  ["quotes", (c) => c.rates.quote(rate), "POST", "/rates", rate, 200, quote],
  ["books", (c) => c.shipments.book(booking, "order:1"), "POST", "/shipments", booking, 201, shipment],
  ["gets a shipment", (c) => c.shipments.get(id), "GET", "/shipments/" + id, undefined, 200, shipment],
  ["lists shipments", (c) => c.shipments.list(), "GET", "/shipments", undefined, 200, page],
  [
    "reads links unchanged",
    (c) => c.shipments.documents(id),
    "GET",
    "/shipments/" + id + "/documents",
    undefined,
    200,
    docs,
  ],
  [
    "requests cancellation",
    (c) => c.shipments.requestCancellation(id, { reason: "Changed" }),
    "POST",
    "/shipments/" + id + "/cancel",
    { reason: "Changed" },
    202,
    shipment,
  ],
  [
    "omits cancellation reason",
    (c) => c.shipments.requestCancellation(id),
    "POST",
    "/shipments/" + id + "/cancel",
    {},
    202,
    shipment,
  ],
  [
    "checks pickup availability",
    (c) => c.pickups.availability(fedex),
    "GET",
    "/pickup-availability?carrier=fedex&postal_code=33250&service_code=EXPRESS&destination_country=US",
    undefined,
    200,
    availability,
  ],
  [
    "books pickup",
    (c) => c.pickups.book(id, window),
    "POST",
    "/shipments/" + id + "/pickup",
    window,
    200,
    shipment,
  ],
  [
    "moves pickup",
    (c) => c.pickups.move(id, window),
    "PUT",
    "/shipments/" + id + "/pickup",
    window,
    200,
    shipment,
  ],
  [
    "cancels pickup",
    (c) => c.pickups.cancel(id),
    "DELETE",
    "/shipments/" + id + "/pickup",
    undefined,
    200,
    shipment,
  ],
]) {
  test(name, async () => {
    const { client, calls } = mock(Response.json(result, { status }));
    assert.deepEqual(await run(client), result);
    assert.equal(calls.length, 1);
    const [call] = calls;
    assert.equal(call.url, base + path);
    assert.equal(call.method, method);
    assert.equal(call.body, JSON.stringify(body));
    assert.equal(call.redirect, "error");
    assert.equal(call.headers.get("Authorization"), "Bearer " + apiKey);
    assert.equal(call.headers.get("Accept"), "application/json");
    assert.equal(call.headers.get("Content-Type"), body ? "application/json" : null);
    assert.equal(call.headers.get("Idempotency-Key"), body === booking ? "order:1" : null);
  });
}

test("booking metadata identifies an idempotent replay", async () => {
  const location = "/api/v1/shipments/" + id;
  const { client, calls } = mock(
    Response.json(shipment, {
      status: 201,
      headers: { "idempotent-replayed": "true", Location: location },
    }),
  );
  assert.deepEqual(await client.shipments.bookWithMetadata(booking, "B".repeat(255)), {
    data: shipment,
    status: 201,
    replayed: true,
    location,
  });
  assert.equal(calls[0].headers.get("Idempotency-Key"), "B".repeat(255));
});

test("list encodes time offsets and cursors as individual parameters", async () => {
  const { client, calls } = mock(Response.json(page));
  const filters = {
    created_after: "2026-01-02T03:04:05+01:00",
    created_before: "2026-12-01T00:00:00Z",
    cursor: page.next_cursor,
    limit: 100,
    status: "paid",
  };
  await client.shipments.list(filters);
  const url = new URL(calls[0].url);
  assert.match(url.search, /%2B01%3A00/);
  assert.deepEqual(Object.fromEntries(url.searchParams), { ...filters, limit: "100" });
});

test("invalid inputs do not reach the network", async () => {
  for (const key of ["", null, " ", "token\nHeader", "bad\tkey"]) {
    assert.throws(() => new VastorgClient({ apiKey: key }), TypeError);
  }
  const { client, calls } = mock();
  for (const key of ["", undefined, "a b", "a\r\nb", "é", "x".repeat(256)]) {
    await assert.rejects(client.shipments.book(booking, key), TypeError);
  }
  for (const limit of [0, -1, 101, 2.5]) {
    await assert.rejects(client.shipments.list({ limit }), RangeError);
  }
  for (const invalid of ["../rates", id + "?x", "VAS-T-2026-0001", undefined]) {
    await assert.rejects(client.shipments.get(invalid), TypeError);
  }
  const cycle = {};
  cycle.ref = cycle;
  for (const invalid of [cycle, [], null, undefined, { n: NaN }, { amount: BigInt(8) }]) {
    await assert.rejects(client.rates.quote(invalid), TypeError);
  }
  await assert.rejects(client.rates.quote({ text: "é".repeat(32768) }), RangeError);
  assert.equal(calls.length, 0);
});

test("provider errors expose recovery information without retrying", async () => {
  const error = {
    code: "fulfilment_error",
    message: "Information about a customer",
    field: "recipient",
    details: { shipment_id: id, ref: "incident" },
  };
  const { client, calls } = mock(
    Response.json(
      { error },
      {
        status: 500,
        headers: { "Retry-After": "361", "Idempotent-Replayed": "true" },
      },
    ),
  );
  await assert.rejects(client.shipments.book(booking, "order-2"), (e) => {
    assert.ok(e instanceof VastorgApiError && e instanceof VastorgError);
    assert.equal(e.status, 500);
    assert.equal(e.errorCode, error.code);
    assert.equal(e.errorMessage, error.message);
    assert.equal(e.field, error.field);
    assert.deepEqual(e.details, error.details);
    assert.equal(e.shipmentId, id);
    assert.equal(e.retryAfter, 361);
    assert.equal(e.replayed, true);
    assert.ok(!String(e).includes(error.message));
    assert.ok(!JSON.stringify(e).includes(error.message));
    return true;
  });
  assert.equal(calls.length, 1);
});

test("unknown API codes are preserved and Retry-After zero is meaningful", async () => {
  const { client } = mock(
    Response.json(
      { error: { code: "new_code", message: "Wait" } },
      {
        status: 429,
        headers: { "Retry-After": "0" },
      },
    ),
  );
  await assert.rejects(client.shipments.list(), {
    status: 429,
    errorCode: "new_code",
    retryAfter: 0,
    field: null,
    shipmentId: null,
    replayed: false,
  });
});

test("malformed responses and wrong resource types are protocol errors", async () => {
  for (const response of [
    new Response("html", { status: 503 }),
    new Response(null, { status: 204 }),
    Response.json([]),
    Response.json(null),
    Response.json(quote),
    Response.json({ object: "shipment", id: "" }),
    Response.json({ error: { message: "missing code" } }, { status: 422 }),
    Response.json({ error: { code: "bad\ncode", message: "invalid" } }, { status: 401 }),
  ]) {
    await assert.rejects(mock(response).client.shipments.get(id), {
      name: VastorgProtocolError.name,
      status: response.status,
      retryAfter: null,
      replayed: false,
    });
  }
});

test("neither client inspection nor failed requests leak credentials", async () => {
  const client = new VastorgClient({
    apiKey,
    fetch: async () => {
      throw new Error(apiKey);
    },
  });
  assert.ok(!inspect(client).includes(apiKey));
  assert.ok(!JSON.stringify(client).includes(apiKey));
  await assert.rejects(client.shipments.list(), (error) => {
    assert.ok(error instanceof VastorgTransportError && !error.aborted);
    assert.ok(!inspect(error).includes(apiKey));
    return true;
  });
  const failure = Response.json(
    {
      error: {
        code: "invalid_api_key",
        message: "Rejected " + apiKey,
        details: [{ echo: apiKey }],
      },
    },
    { status: 401 },
  );
  await assert.rejects(mock(failure).client.shipments.list(), (error) => {
    assert.ok(error instanceof VastorgApiError);
    assert.ok(!error.errorMessage.includes(apiKey));
    assert.ok(!JSON.stringify(error.details).includes(apiKey));
    return true;
  });
});

test("an aborted signal stops the request", async () => {
  const { client, calls } = mock();
  await assert.rejects(client.shipments.list({}, { signal: AbortSignal.abort() }), {
    name: VastorgTransportError.name,
    aborted: true,
  });
  assert.equal(calls.length, 0);
});

test("failed body read has an unknown outcome without exposing the underlying error", async () => {
  const { client, calls } = mock({
    text: async () => {
      throw new Error(apiKey);
    },
  });
  await assert.rejects(client.shipments.book(booking, "booking-1"), {
    name: VastorgTransportError.name,
    aborted: false,
  });
  assert.equal(calls.length, 1);
});

test("non-JSON failures preserve retry and replay metadata", async () => {
  const { client } = mock(
    new Response("maintenance", {
      status: 503,
      headers: { "Retry-After": "60", "Idempotent-Replayed": "true" },
    }),
  );
  await assert.rejects(client.shipments.book(booking, "booking-1"), {
    name: VastorgProtocolError.name,
    status: 503,
    retryAfter: 60,
    replayed: true,
  });
});

test("an invalid echoed error code cannot expose a credential", async () => {
  const { client } = mock(
    Response.json(
      {
        error: {
          code: apiKey,
          message: "provider error",
        },
      },
      { status: 401 },
    ),
  );
  await assert.rejects(client.shipments.list(), (e) => {
    assert.ok(e instanceof VastorgProtocolError);
    assert.ok(!inspect(e).includes(apiKey));
    return true;
  });
});

test("document readiness distinguishes a missing retry delay from zero", async () => {
  const { client } = mock(
    Response.json(
      {
        error: {
          code: "documents_not_ready",
          message: "No label yet",
        },
      },
      { status: 409 },
    ),
  );
  await assert.rejects(client.shipments.documents(id), {
    status: 409,
    errorCode: "documents_not_ready",
    retryAfter: null,
    replayed: false,
  });
});
