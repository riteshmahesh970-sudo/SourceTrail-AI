import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { localJournal } from "../checkoutRunner.ts";
import { checkout, capabilities } from "../checkout.ts";
import { checkoutRoute } from "../worker.ts";
import { blankBook, bookKey, loadBook, type Bill } from "../actions.ts";
import { billLink, duplicate, settle, returned } from "../bills.ts";
import { setup } from "./browser.ts";
import { setTimeout as wait } from "node:timers/promises";

const migration = readFileSync("drizzle/0000_checkouts.sql", "utf8");
const env = {
  ST_RZP_KEY_ID: "rzp_test_example",
  ST_RZP_ACCOUNT: "123456789",
  ST_RZP_SECRET: "not-a-real-key",
  ST_RZP_PAYEES: JSON.stringify([{ id: "fa_fake123", name: "Tea shop" }]),
  ST_DUFFEL_TOKEN: "duffel_test_placeholder",
};
const vendor = {
  channel: "payout",
  account: "fa_fake123",
  amount: 9500,
  invoice: "INV-42",
};
const date = new Date(Date.now() + 86400000 * 20).toISOString().slice(0, 10);
const trip = {
  channel: "flight",
  from: "BLR",
  to: "BOM",
  day: date,
  offer: "off_01234",
  passenger: {
    title: "ms",
    gender: "f",
    given_name: "Example",
    family_name: "Tester",
    born_on: "1994-09-12",
    phone_number: "+919999999990",
    email: "test@example.org",
  },
};

function fixture(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const storage = localJournal(db, migration);
  const posts: any[] = [],
    urls: string[] = [];
  const config = {
    lost: false,
    invalid: false,
    amount: "6300.00",
    vpa: "test@bank",
    status: "processing",
    issued: true,
    flightPrice: "6300.00",
  };
  let payout: any, order: any;
  const request: typeof fetch = async (url, init) => {
    const path = new URL(String(url)).pathname;
    urls.push(path);
    const head = new Headers(init?.headers);
    const payload = JSON.parse(String(init?.body || "{}"));
    assert.equal(init?.redirect, "error");
    if (path.startsWith("/air/")) {
      assert.ok(head.get("authorization")?.startsWith("Bearer duffel_test_"));
      assert.equal(head.get("duffel-version"), "v2");
      const data = {
        id: trip.offer,
        live_mode: false,
        total_amount: config.amount,
        total_currency: "INR",
        expires_at: new Date(
          Math.ceil(Date.now() / 3600000) * 3600000 + 7200000,
        ).toISOString(),
        passengers: [{ id: "pas_12345" }],
        slices: [
          {
            segments: [
              {
                origin: { iata_code: "BLR" },
                destination: { iata_code: "BOM" },
                operating_carrier: { name: "Example Air" },
                marketing_carrier: { iata_code: "XX" },
                marketing_carrier_flight_number: "173",
                departing_at: date + "T13:15:00",
                arriving_at: date + "T15:00:00",
              },
            ],
          },
        ],
      };
      if (path === "/air/offer_requests")
        return Response.json({ data: { id: "orq_00001" } });
      if (path === "/air/offers")
        return Response.json({ data: [{ ...data, live_mode: true }, data] });
      if (path === "/air/offers/" + trip.offer) return Response.json({ data });
      if (path === "/air/orders") {
        posts.push(payload.data);
        if (config.lost) throw Error("timeout");
        order = {
          ...data,
          id: "ord_test123",
          metadata: payload.data.metadata,
          total_amount: config.flightPrice,
          booking_reference: "ABC123",
        };
      }
      if (order && path.startsWith("/air/orders"))
        return Response.json({
          data: {
            ...order,
            documents: config.issued
              ? [{ type: "electronic_ticket", unique_identifier: "123123" }]
              : [],
          },
        });
    }
    if (path === "/v1/fund_accounts/fa_fake123")
      return Response.json({
        id: vendor.account,
        active: true,
        account_type: "vpa",
        vpa: { address: config.vpa },
      });
    if (path === "/v1/payouts") {
      posts.push(payload);
      assert.equal(head.get("X-Payout-Idempotency"), payload.reference_id);
      assert.equal(payload.queue_if_low_balance, false);
      if (config.lost) throw Error("timeout");
      payout = {
        id: "pout_123456",
        amount: payload.amount,
        currency: "INR",
        mode: "UPI",
        fund_account_id: payload.fund_account_id,
        reference_id: payload.reference_id,
      };
    }
    if (payout && path.startsWith("/v1/payouts"))
      return Response.json({
        ...payout,
        amount: config.invalid ? 17 : payout.amount,
        status: config.status,
      });
    throw Error("Unexpected route");
  };
  const call = async (
    op: string,
    data: object = {},
    owner = "local",
  ): Promise<any> => checkout(storage, env, owner, op, data, request);
  const confirm = (id: string, data: object) =>
    call("confirm", { ...data, id, mode: "test", approve: true });
  return { db, call, confirm, posts, urls, config };
}
test("Live providers fail closed by default, no credentials in options", () => {
  assert.equal(
    capabilities({ ST_DUFFEL_TOKEN: "duffel_live_example" }).flight,
    null,
  );
  assert.equal(
    capabilities({ ...env, ST_RZP_KEY_ID: "rzp_live_sample" }).payout,
    null,
  );
  assert.equal(capabilities({ ...env, ST_RZP_PAYEES: "{}" }).payout, null);
  assert.doesNotMatch(
    JSON.stringify(capabilities(env)),
    /key|secret|123456789|duffel_test/,
  );
});
test("Hosted checkout is gated by same-origin POST, owner ID and custom header", async () => {
  const origin = "https://example.org";
  const go = (person: string, ref = origin, tag = "1") =>
    checkoutRoute(
      new Request(origin + "/api/checkout/options", {
        method: "POST",
        body: "{}",
        headers: {
          "content-length": "2",
          "content-type": "application/json",
          Origin: ref,
          "oai-authenticated-user-id": person,
          "X-SourceTrail-Checkout": tag,
        },
      }),
      { ...env, DB: {}, ST_CHECKOUT_OWNER: "owner" },
    );
  assert.equal((await go("owner", "https://other.test")).status, 403);
  assert.equal((await go("owner", origin, "0")).status, 403);
  assert.equal((await (await go("guest")).json()).flight, null);
  assert.equal((await (await go("owner")).json()).flight, "test");
});
test("Only configured vendors and bounded integer paise pass review", async (t) => {
  const { call, urls } = fixture(t);
  for (const x of [
    { account: "fa_other" },
    { amount: -1 },
    { amount: 0.1 },
    { amount: 100001 },
    { invoice: "bad name" },
    { amount: "0" },
  ])
    await assert.rejects(call("prepare", { ...vendor, ...x }));
  assert.equal(urls.length, 0);
});
test("Review expires, is scoped to its owner and requires explicit approval", async (t) => {
  const { call, confirm, db, posts } = fixture(t);
  const { id } = await call("prepare", vendor);
  await assert.rejects(call("confirm", { ...vendor, id, mode: "test" }));
  await assert.rejects(
    call("confirm", { ...vendor, id, approve: true, mode: "test" }, "other"),
  );
  db.exec("UPDATE checkouts SET expires=0");
  await assert.rejects(confirm(id, vendor));
  assert.equal(posts.length, 0);
});
test("A changed amount or VPA cannot consume the review", async (t) => {
  const { call, confirm, posts, config } = fixture(t);
  const { id } = await call("prepare", vendor);
  await assert.rejects(confirm(id, { ...vendor, amount: 1000 }));
  config.vpa = "another@bank";
  await assert.rejects(confirm(id, vendor));
  assert.equal(posts.length, 0);
});
test("Two concurrent confirms send once. Pending and reversed are distinct", async (t) => {
  const { call, confirm, posts, config } = fixture(t);
  const { id } = await call("prepare", vendor);
  const results = await Promise.allSettled([
    confirm(id, vendor),
    confirm(id, vendor),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(posts.length, 1);
  assert.equal((await call("history")).rows[0].state, "pending");
  config.status = "processed";
  assert.equal((await call("status", { id })).state, "processed");
  config.status = "reversed";
  assert.equal((await call("status", { id })).state, "reversed");
  config.invalid = true;
  await assert.rejects(call("status", { id }));
  assert.equal((await call("history", {}, "other")).rows.length, 0);
  await assert.rejects(call("prepare", { ...vendor, invoice: "inv-42" }));
  assert.equal(posts.length, 1);
});
for (const x of [trip, vendor])
  test("Uncertain " + x.channel + " is never silently retried", async (t) => {
    const { call, confirm, posts, config } = fixture(t);
    const { id } = await call("prepare", x);
    config.lost = true;
    assert.equal((await confirm(id, x)).state, "unknown");
    await assert.rejects(confirm(id, x));
    await assert.rejects(call("prepare", x));
    assert.equal(posts.length, 1);
  });
test("Flight search filters wrong modes, and order metadata binds the receipt", async (t) => {
  const { call, confirm, posts, db, config } = fixture(t);
  assert.equal((await call("search", trip)).offers.length, 1);
  const { id } = await call("prepare", trip);
  config.issued = false;
  const order = await confirm(id, trip);
  assert.equal(order.state, "reserved");
  assert.equal(order.receipt, "ABC123");
  assert.equal(posts[0].passengers[0].id, "pas_12345");
  assert.equal(posts[0].payments[0].amount, "6300.00");
  assert.equal(posts[0].metadata.sourcetrail, id);
  config.issued = true;
  assert.equal((await call("status", { id })).state, "ticket issued");
  assert.doesNotMatch(
    JSON.stringify(db.prepare("SELECT * FROM checkouts").all()),
    /Tester|example.org|1994-|919999|duffel_test/,
  );
});
test("Stale fares, minors, unexpected airports and altered passenger details are rejected", async (t) => {
  const { call, confirm, posts, config } = fixture(t);
  await assert.rejects(call("search", { ...trip, to: "LHR" }));
  await assert.rejects(
    call("prepare", {
      ...trip,
      passenger: { ...trip.passenger, born_on: date },
    }),
  );
  const { id } = await call("prepare", trip);
  await assert.rejects(
    confirm(id, {
      ...trip,
      passenger: { ...trip.passenger, email: "different@example.org" },
    }),
  );
  config.amount = "6400.00";
  await assert.rejects(confirm(id, trip));
  assert.equal(posts.length, 0);
});
test("Mismatched provider amount cannot mark a ticket issued", async (t) => {
  const { call, confirm, config } = fixture(t);
  config.flightPrice = "6301.00";
  const { id } = await call("prepare", trip);
  assert.equal((await confirm(id, trip)).state, "unknown");
});
const bill: Bill = {
  id: "one",
  name: "Power",
  payee: "Utility",
  address: "vendor@bank",
  due: "2027-01-31",
  state: "open",
  ref: "",
  cents: 90000,
  monthly: true,
  anchor: 31,
};
test("V8 backups migrate, bill details are validated and unsafe duplicates caught", () => {
  const old: any = blankBook();
  delete old.bills;
  assert.deepEqual(loadBook(JSON.stringify(old)).bills, []);
  const b = { ...blankBook(), bills: [bill] };
  assert.throws(() =>
    loadBook(JSON.stringify({ ...b, bills: [{ ...bill, address: "x&am=2" }] })),
  );
  assert.ok(duplicate(b, { ...bill, id: "two" }));
  assert.match(billLink(bill), /am=900.00/);
});
test("Untrusted app result never debits ledger, settlement applies once, month-end remains anchored", () => {
  const x: Bill = { ...bill, ref: "st1234567890123", state: "checking" };
  const b = { ...blankBook(), bills: [x] };
  assert.throws(() => billLink(x));
  assert.equal(returned(b, "another", "reported"), b);
  const hinted = returned(b, x.ref, "reported");
  assert.equal(hinted.bills[0].state, "reported");
  assert.equal(hinted.ledger.length, 0);
  const done = settle(hinted, x.id, x.due, "two");
  assert.equal(done.ledger.length, 1);
  assert.equal(done.bills[0].due, "2027-02-28");
  assert.throws(() => settle(done, "one", x.due, "three"));
  done.bills[0].state = "checking";
  done.bills[0].ref = "st2234567890123";
  assert.equal(
    settle(done, "two", "2027-02-28", "three").bills[0].due,
    "2027-03-31",
  );
});
test("Phone bill review saves a recurring reminder offline and returns to edit", async (t) => {
  const u = await setup(t, { daily: true });
  await u.click("Assistant");
  await u.click(u.all(".v-tile")[5]);
  for (const [key, value] of Object.entries({
    bill: "Electricity",
    payee: "Supplier",
    address: "shop@bank",
    cost: "52.09",
  })) {
    const field = u.d.querySelector<HTMLInputElement>(
      'input[name="' + key + '"]',
    )!;
    field.value = value;
  }
  await u.click(u.d.querySelector<HTMLInputElement>('input[name="monthly"]')!);
  await u.click("Review payment");
  assert.ok(u.button("Open UPI app"));
  await u.click("Save bill");
  const b = loadBook(u.w.localStorage.getItem(bookKey)!);
  assert.equal(b.bills[0].monthly, true);
  assert.equal(b.bills[0].cents, 5209);
  await u.click("Review bill");
  await u.click("Edit details");
  assert.equal(
    u.d.querySelector<HTMLInputElement>('input[name="cost"]')!.value,
    "52.09",
  );
});
test("Travel on phone retains an optional departure and local reference", async (t) => {
  const u = await setup(t, { daily: true });
  await u.click("Assistant");
  await u.click(u.all(".v-tile")[4]);
  for (const [key, value] of Object.entries({
    from: "Delhi",
    to: "Udupi",
    departure: "15:30",
  }))
    u.d.querySelector<HTMLInputElement>('input[name="' + key + '"]')!.value =
      value;
  await u.click("Save trip");
  await u.click("I booked it");
  u.d.querySelector<HTMLInputElement>('input[name="reference"]')!.value =
    "TEST123";
  await u.click("Save reference");
  await wait(10);
  const b = loadBook(u.w.localStorage.getItem(bookKey)!);
  assert.equal(b.trips[0].departure, "15:30");
  assert.equal(b.trips[0].reference, "TEST123");
  assert.ok(b.trips[0].confirmed);
});

test("Android bridge persists attempt before pay, advisory return then one confirmed expense", async (t) => {
  let pay: any,
    active = false;
  const u = await setup(t, {
    daily: true,
    android: (p) => {
      if (p.action === "status")
        return JSON.stringify({ enabled: active, support: true });
      if (p.action === "enable") active = true;
      if (p.action === "pay") pay = p;
      if (p.action === "result")
        return pay
          ? JSON.stringify({ ref: pay.ref, status: "reported" })
          : "{}";
      return "ok";
    },
  });
  await u.click("Assistant");
  await u.click(u.all(".v-tile")[5]);
  for (const [name, v] of Object.entries({
    bill: "Power",
    payee: "Supplier",
    address: "shop@bank",
    cost: "52.09",
  }))
    u.d.querySelector<HTMLInputElement>('input[name="' + name + '"]')!.value =
      v;
  const book = () => loadBook(u.w.localStorage.getItem(bookKey)!);
  await u.click("Review payment");
  await u.click("Open UPI app");
  assert.equal(book().bills[0].state, "checking");
  assert.equal(new URL(pay.url).searchParams.get("tr"), book().bills[0].ref);
  u.w.dispatchEvent(
    new u.w.CustomEvent("st-native", { detail: { payment: "ready" } }),
  );
  await u.until(() => book().bills[0].state === "reported");
  assert.equal(book().ledger.length, 0);
  u.w.confirm = () => false;
  await u.click("I verified payment");
  assert.equal(book().ledger.length, 0);
  u.w.confirm = () => true;
  await u.click("I verified payment");
  assert.equal(book().ledger.length, 1);
  assert.equal(book().ledger[0].cents, 5209);
  await u.click("All tools");
  await u.click(u.all(".v-tile")[7]);
  await u.click("Enable alerts");
  assert.ok(u.button("Choose agenda file"));
  assert.ok(u.button("Test notification"));
});
test("Flight checkout in packaged desktop interface uses the reviewed fare and respects cancel", async (t) => {
  const fx = fixture(t);
  const u = await setup(t, {
    daily: true,
    desktop: async (url, opt) => {
      const p = String(url);
      if (p === "/api/changes") return Response.json([]);
      if (p === "/api/snapshots") return Response.json({});
      return Response.json(
        await fx.call(p.split("/").at(-1)!, JSON.parse(String(opt!.body))),
      );
    },
  });
  await u.click("Assistant");
  await u.click(u.all(".v-tile")[4]);
  const fill = (name: string, v: string) => {
    u.d.querySelector<HTMLInputElement>(
      '.st-provider [name="' + name + '"]',
    )!.value = v;
  };
  fill("from", "BLR");
  fill("to", "BOM");
  fill("day", date);
  await u.click("Search direct flights");
  await u.until(() => u.button("Choose fare"));
  await u.click("Choose fare");
  for (const [k, v] of Object.entries(trip.passenger)) fill(k, v);
  await u.click("Refresh price and review");
  await u.until(() => u.button("Confirm sandbox order"));
  u.w.confirm = () => false;
  await u.click("Confirm sandbox order");
  assert.equal(fx.posts.length, 0);
  u.w.confirm = () => true;
  await u.click("Confirm sandbox order");
  await u.until(() => u.d.body.textContent?.includes("ABC123"));
  assert.equal(fx.posts.length, 1);
  assert.ok(!u.button("Add to travel plans"));
});
