/** Server-only single-user checkout. Shared by the private Worker and loopback desktop. */
import { validDay } from "./dayIntent.ts";
export type Settings = Record<string, string | undefined>;
export interface Journal {
  get(sql: string, ...args: (number | string)[]): Promise<any>;
  all(sql: string, ...args: (number | string)[]): Promise<any[]>;
  run(sql: string, ...args: (number | string)[]): Promise<number>;
}
type Json = Record<string, any>;
type Channel = "flight" | "payout";
export type Mode = "test" | "live";
export class CheckoutError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
function requireThat(
  ok: unknown,
  msg = "Check the details and try again.",
  code = 400,
): asserts ok {
  if (!ok) throw new CheckoutError(msg, code);
}
const digest = async (x: unknown) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(x)),
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
const code = (x: any, pattern: RegExp) =>
  typeof x === "string" && pattern.test(x);
const plain = (x: any, n: number) =>
  typeof x === "string" &&
  x.trim().length > 0 &&
  x.length <= n &&
  !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(x);
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const airports = new Set(
  "BLR BOM DEL MAA HYD CCU GOI GOX COK AMD PNQ LKO IXE TRV CJB GAU JAI IXC IDR VNS IXB PAT BBI NAG SXR ATQ VTZ TRZ IXM HBX MYQ IXG IXA IXR RPR DED".split(
    " ",
  ),
);
function itinerary(x: Json) {
  requireThat(
    airports.has(x.from) && airports.has(x.to) && x.from !== x.to,
    "Use two supported Indian airport codes.",
  );
  requireThat(
    validDay(x.day) &&
      x.day > today() &&
      Date.parse(x.day) - Date.parse(today()) <= 365 * 86400000,
    "Choose a date in the next year, from tomorrow.",
  );
  return { from: x.from, to: x.to, day: x.day };
}
function passenger(p: Json, date: string) {
  requireThat(
    p &&
      plain(p.given_name, 45) &&
      plain(p.family_name, 45) &&
      [p.given_name, p.family_name].every((v) =>
        /^[\p{L}][\p{L} .'-]*$/u.test(v),
      ),
    "Enter the adult passenger's name as on their ID.",
  );
  requireThat(
    validDay(p.born_on) &&
      p.born_on >= "1900-01-01" &&
      p.born_on <= String(Number(date.slice(0, 4)) - 18) + date.slice(4),
    "Only one adult aged 18 or over is supported.",
  );
  requireThat(
    ["mr", "mrs", "ms", "miss", "dr"].includes(p.title) &&
      ["m", "f"].includes(p.gender) &&
      plain(p.email, 150) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email) &&
      code(p.phone_number, /^\+[1-9][0-9]{7,14}$/),
    "Check title, gender, email and international phone.",
  );
  return {
    title: p.title,
    gender: p.gender,
    given_name: p.given_name.trim(),
    family_name: p.family_name.trim(),
    born_on: p.born_on,
    email: p.email,
    phone_number: p.phone_number,
  };
}
function config(env: Settings, channel: Channel): Mode | null {
  const key = channel === "flight" ? env.ST_DUFFEL_TOKEN : env.ST_RZP_KEY_ID;
  if (!key) return null;
  if (
    channel === "payout" &&
    !(
      env.ST_RZP_SECRET &&
      code(env.ST_RZP_ACCOUNT, /^[A-Za-z0-9]{5,36}$/) &&
      accounts(env).length
    )
  )
    return null;
  const prefix = channel === "flight" ? "duffel_" : "rzp_";
  if (key.startsWith(prefix + "test_")) return "test";
  if (
    key.startsWith(prefix + "live_") &&
    env.ST_LIVE_CHECKOUT === "I_APPROVE_LIVE_MODE"
  )
    return "live";
  return null;
}
function accounts(env: Settings): { id: string; name: string }[] {
  try {
    const list = JSON.parse(env.ST_RZP_PAYEES || "[]");
    return Array.isArray(list)
      ? list
          .filter(
            (x) =>
              x && code(x.id, /^fa_[A-Za-z0-9]{6,35}$/) && plain(x.name, 65),
          )
          .slice(0, 25)
          .map(({ id, name }) => ({ id, name }))
      : [];
  } catch {
    return [];
  }
}
export function capabilities(env: Settings) {
  const payout = config(env, "payout");
  return {
    flight: config(env, "flight"),
    payout,
    accounts: payout ? accounts(env) : [],
  };
}
function displayOffer(o: Json, t: ReturnType<typeof itinerary>, mode: Mode) {
  const segments = o?.slices?.[0]?.segments,
    s = segments?.[0],
    p = o?.passengers?.[0];
  requireThat(
    o?.live_mode === (mode === "live") &&
      o?.slices?.length === 1 &&
      segments?.length === 1 &&
      s?.origin?.iata_code === t.from &&
      s?.destination?.iata_code === t.to &&
      s?.departing_at?.slice(0, 10) === t.day &&
      !s.stops?.length &&
      !o.passenger_identity_documents_required &&
      o.passengers?.length === 1 &&
      code(p?.id, /^pas_[\w-]{4,80}$/) &&
      code(o?.id, /^off_[\w-]{4,80}$/),
    "No matching direct flight available.",
    409,
  );
  requireThat(
    code(o.total_amount, /^\d{1,8}(\.\d{1,3})?$/) &&
      Number(o.total_amount) > 0 &&
      code(o.total_currency, /^[A-Z]{3}$/) &&
      Date.parse(o.expires_at) > Date.now() + 15000 &&
      plain(s.operating_carrier?.name, 120) &&
      plain(s.departing_at, 40) &&
      plain(s.arriving_at, 40),
    "Fare expired or incomplete. Search again.",
    409,
  );
  const bags = s.passengers?.[0]?.baggages;
  const terms = (k: string) =>
    o.conditions?.[k]?.allowed === true
      ? "permitted, fees may apply"
      : o.conditions?.[k]?.allowed === false
        ? "not permitted"
        : "check with airline";
  return {
    ...t,
    offer: o.id,
    carrier: s.operating_carrier.name,
    number:
      String(s.marketing_carrier?.iata_code || "") +
      String(s.marketing_carrier_flight_number || ""),
    leave: s.departing_at,
    arrive: s.arriving_at,
    amount: o.total_amount,
    currency: o.total_currency,
    expires: o.expires_at,
    bags:
      Array.isArray(bags) && bags.length
        ? bags.map((b) => String(b.quantity) + " " + b.type).join(", ")
        : "Check allowance with airline",
    terms:
      "Changes " +
      terms("change_before_departure") +
      " · Refunds " +
      terms("refund_before_departure"),
  };
}
const orderCode = /^ord_[A-Za-z0-9_-]{4,90}$/,
  payoutCode = /^pout_[A-Za-z0-9]{5,50}$/;
function resolveStatus(row: Json, x: Json) {
  const s = JSON.parse(row.summary);
  if (row.channel === "payout") {
    requireThat(
      code(x?.id, payoutCode) &&
        x.reference_id === row.id &&
        x.fund_account_id === s.account &&
        x.mode === "UPI" &&
        x.currency === "INR" &&
        x.amount === s.amount &&
        (!row.remote || x.id === row.remote),
      "Mismatched payout",
      409,
    );
    const state =
      (
        {
          processed: "processed",
          failed: "failed",
          cancelled: "cancelled",
          reversed: "reversed",
          rejected: "rejected",
          queued: "pending",
          pending: "pending",
          processing: "pending",
        } as Record<string, string>
      )[String(x.status)] || "unknown";
    return { state, remote: x.id, receipt: plain(x.utr, 64) ? x.utr : "" };
  }
  requireThat(
    code(x?.id, orderCode) &&
      x.live_mode === (row.mode === "live") &&
      (!row.remote || x.id === row.remote) &&
      x.metadata?.sourcetrail === row.id &&
      x.total_currency === s.currency &&
      x.total_amount === s.amount &&
      x.slices?.[0]?.segments?.[0]?.origin?.iata_code === s.from &&
      x.slices[0].segments.at(-1).destination?.iata_code === s.to,
    "Mismatched order",
    409,
  );
  const receipt = plain(x.booking_reference, 48) ? x.booking_reference : "";
  const issued = x.documents?.some(
    (d: Json) =>
      d.type === "electronic_ticket" && plain(d.unique_identifier, 64),
  );
  return {
    state: x.cancelled_at
      ? "cancelled"
      : x.airline_initiated_changes?.length
        ? "check changes"
        : receipt && issued
          ? "ticket issued"
          : receipt
            ? "reserved"
            : "pending",
    remote: x.id,
    receipt,
  };
}
export async function checkout(
  db: Journal,
  env: Settings,
  owner: string,
  op: string,
  x: Json,
  request: typeof fetch = fetch,
) {
  requireThat(!!owner, "Sign in to use checkout.", 403);
  requireThat(x && typeof x === "object" && !Array.isArray(x));
  const caps = capabilities(env);
  if (op === "options") return caps;
  const cols = "id,channel,mode,state,created,summary,remote,receipt";
  const show = (r: Json) => ({ ...r, summary: JSON.parse(r.summary) });
  if (op === "history")
    return {
      rows: (
        await db.all(
          "SELECT " +
            cols +
            " FROM checkouts WHERE owner=? AND state!='review' ORDER BY created DESC LIMIT 40",
          owner,
        )
      ).map(show),
    };
  async function provider(
    kind: Channel,
    path: string,
    body?: Json,
    key?: string,
  ) {
    const flight = kind === "flight";
    const headers: Record<string, string> = flight
      ? {
          Authorization: "Bearer " + env.ST_DUFFEL_TOKEN,
          "Duffel-Version": "v2",
        }
      : {
          Authorization:
            "Basic " + btoa(env.ST_RZP_KEY_ID + ":" + env.ST_RZP_SECRET),
        };
    headers.Accept = "application/json";
    headers["Content-Type"] = "application/json";
    if (key) headers["X-Payout-Idempotency"] = key;
    const res = await request(
      (flight
        ? "https://api.duffel.com/air/"
        : "https://api.razorpay.com/v1/") + path,
      {
        headers,
        redirect: "error",
        method: body ? "POST" : "GET",
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(body && path === "orders" ? 65000 : 19000),
      },
    );
    requireThat(
      res.ok,
      "Provider unavailable or request rejected. Check your provider account.",
      502,
    );
    const obj = await res.json();
    return flight ? obj.data : obj;
  }
  if (op === "search") {
    const mode = caps.flight;
    requireThat(mode, "Flight booking is not configured.", 503);
    const t = itinerary(x);
    const res = await provider(
      "flight",
      "offer_requests?return_offers=false&supplier_timeout=10000",
      {
        data: {
          slices: [
            { origin: t.from, destination: t.to, departure_date: t.day },
          ],
          passengers: [{ type: "adult" }],
          cabin_class: "economy",
          max_connections: 0,
        },
      },
    );
    requireThat(
      code(res.id, /^orq_[\w-]{4,80}$/),
      "Invalid search response",
      502,
    );
    const offers = await provider(
      "flight",
      "offers?offer_request_id=" + res.id + "&limit=30&sort=total_amount",
    );
    const matches = [];
    for (const o of offers) {
      try {
        matches.push(displayOffer(o, t, mode));
      } catch {
        continue;
      }
    }
    return { offers: matches.slice(0, 8), mode };
  }
  requireThat(
    ["prepare", "confirm", "status"].includes(op),
    "Unknown action",
    404,
  );
  let row: Json | undefined;
  if (op !== "prepare") {
    requireThat(code(x.id, /^[a-f0-9-]{36}$/));
    row = await db.get(
      "SELECT * FROM checkouts WHERE owner=? AND id=?",
      owner,
      x.id,
    );
    requireThat(row, "Review not found", 404);
  }
  const channel: Channel = row?.channel || x.channel;
  requireThat(channel === "flight" || channel === "payout");
  const mode = caps[channel];
  requireThat(
    mode && (!row || row.mode === mode),
    "Provider disabled or account mode changed.",
    409,
  );
  if (op === "status") {
    requireThat(
      row &&
        row.remote &&
        code(row.remote, channel === "flight" ? orderCode : payoutCode),
      "No provider ID. Check the provider before taking further action.",
      409,
    );
    const result = resolveStatus(
      row,
      await provider(
        channel,
        (channel === "flight" ? "orders/" : "payouts/") + row.remote,
      ),
    );
    await db.run(
      "UPDATE checkouts SET state=?,receipt=? WHERE owner=? AND id=? AND state=?",
      result.state,
      result.receipt,
      owner,
      x.id,
      row.state,
    );
    return result;
  }
  if (row)
    requireThat(
      row.state === "review" &&
        Date.now() < row.expires &&
        x.approve === true &&
        x.mode === mode,
      "Review expired or already used.",
      409,
    );
  let summary: Json,
    identity: unknown,
    details: Json,
    expires = Date.now() + 120000;
  if (channel === "flight") {
    const t = itinerary(x),
      p = passenger(x.passenger, t.day);
    requireThat(code(x.offer, /^off_[\w-]{4,80}$/));
    const offer = await provider(channel, "offers/" + x.offer);
    summary = displayOffer(offer, t, mode);
    requireThat(summary.offer === x.offer, "Offer changed.", 409);
    expires = Math.min(expires, Date.parse(summary.expires) - 10000);
    details = { ...p, id: offer.passengers[0].id };
    identity = [
      t,
      p.given_name.toLowerCase(),
      p.family_name.toLowerCase(),
      p.born_on,
    ];
  } else {
    const a = caps.accounts.find((a) => a.id === x.account);
    const limit = Number(env.ST_RZP_MAX_PAISE || 100000);
    requireThat(
      a &&
        Number.isSafeInteger(x.amount) &&
        x.amount >= 100 &&
        Number.isSafeInteger(limit) &&
        x.amount <= limit &&
        code(x.invoice, /^[A-Za-z0-9][A-Za-z0-9._/-]{1,39}$/),
      "Check approved vendor, invoice and amount against your transfer limit.",
    );
    const f = await provider(channel, "fund_accounts/" + a.id);
    requireThat(
      f?.id === a.id &&
        f.active === true &&
        f.account_type === "vpa" &&
        code(f.vpa?.address, /^[a-z0-9._-]{2,80}@[a-z0-9.-]{2,40}$/i),
      "Active UPI fund account required.",
      409,
    );
    summary = {
      account: a.id,
      vendor: a.name,
      vpa: f.vpa.address,
      invoice: x.invoice,
      amount: x.amount,
      currency: "INR",
    };
    details = {
      account_number: env.ST_RZP_ACCOUNT,
      fund_account_id: a.id,
      amount: x.amount,
      currency: "INR",
      mode: "UPI",
      purpose: "vendor bill",
      queue_if_low_balance: false,
    };
    identity = [a.id, x.invoice.toUpperCase()];
  }
  const fingerprint = await digest([owner, channel, mode, identity]);
  const binding = await digest([
    fingerprint,
    summary,
    details,
    channel === "flight" ? env.ST_DUFFEL_TOKEN : env.ST_RZP_KEY_ID,
  ]);
  const id = row?.id || crypto.randomUUID();
  if (!row) {
    const changed = await db.run(
      "INSERT INTO checkouts(fingerprint,id,owner,channel,mode,state,created,expires,binding,summary) VALUES (?,?,?,?,?,'review',?,?,?,?) ON CONFLICT(fingerprint) DO UPDATE SET id=excluded.id,created=excluded.created,expires=excluded.expires,binding=excluded.binding,summary=excluded.summary WHERE checkouts.state='review'",
      fingerprint,
      id,
      owner,
      channel,
      mode,
      Date.now(),
      expires,
      binding,
      JSON.stringify(summary),
    );
    requireThat(
      changed === 1,
      "This invoice or passenger itinerary has already been submitted. Check activity first.",
      409,
    );
    return { id, mode, summary, expires };
  }
  // Atomically consume the precise, unexpired review before external I/O. A lost reply cannot trigger a replay.
  const claimed = await db.run(
    "UPDATE checkouts SET state='submitted' WHERE id=? AND owner=? AND fingerprint=? AND binding=? AND state='review' AND expires>?",
    id,
    owner,
    fingerprint,
    binding,
    Date.now(),
  );
  requireThat(
    claimed === 1,
    "The price, payee or details changed, or the review was used. Check activity.",
    409,
  );
  try {
    const result =
      channel === "flight"
        ? await provider(channel, "orders", {
            data: {
              type: "instant",
              selected_offers: [summary.offer],
              passengers: [details],
              payments: [
                {
                  type: "balance",
                  amount: summary.amount,
                  currency: summary.currency,
                },
              ],
              metadata: { sourcetrail: id },
            },
          })
        : await provider(
            channel,
            "payouts",
            {
              ...details,
              reference_id: id,
              notes: { invoice: summary.invoice },
            },
            id,
          );
    const verified = resolveStatus(row, result);
    await db.run(
      "UPDATE checkouts SET state=?,remote=?,receipt=? WHERE owner=? AND id=?",
      verified.state,
      verified.remote,
      verified.receipt,
      owner,
      id,
    );
    return verified;
  } catch {
    await db.run(
      "UPDATE checkouts SET state='unknown' WHERE owner=? AND id=? AND state='submitted'",
      owner,
      id,
    );
    return { state: "unknown" };
  }
}
