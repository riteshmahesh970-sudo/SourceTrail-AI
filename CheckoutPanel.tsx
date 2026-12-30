import { useEffect, useState, useRef } from "react";
import { ShieldCheck, Plane, Wallet } from "lucide-react";
import { type Trip, money, rupees } from "./actions.ts";
import { offset, shortDate } from "./dayIntent.ts";
import { portable } from "./ui.tsx";
type Data = Record<string, any>;
export async function run(op: string, x: Data = {}) {
  const res = await fetch("/api/checkout/" + op, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(op === "options" ? 6000 : 105000),
    headers: {
      "Content-Type": "application/json",
      "X-SourceTrail-Checkout": "1",
      "X-SourceTrail":
        document
          .querySelector('meta[name="st-token"]')
          ?.getAttribute("content") || "",
    },
    body: JSON.stringify(x),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Check your connection or provider.");
  return data;
}
function Price({ q }: { q: Data }) {
  return q.offer ? (
    <div>
      <b>
        {q.from} to {q.to} · {q.currency} {q.amount}
      </b>
      <small>
        {q.carrier} · {q.number} · Economy
      </small>
      <small>
        {q.leave.replace("T", " ")} to {q.arrive.replace("T", " ")} · local
        times
      </small>
      <small>Bag allowance · {q.bags}</small>
      <small>{q.terms}</small>
    </div>
  ) : (
    <div>
      <b>
        {q.vendor} · {rupees(q.amount)}
      </b>
      <small>
        {q.vpa} · Invoice {q.invoice}
      </small>
    </div>
  );
}
const airport = (s: string) =>
  ({
    bengaluru: "BLR",
    bangalore: "BLR",
    delhi: "DEL",
    mumbai: "BOM",
    hyderabad: "HYD",
    chennai: "MAA",
    kolkata: "CCU",
    mysuru: "MYQ",
    mangalore: "IXE",
  })[s.toLowerCase()] || (/^[a-z]{3}$/i.test(s) ? s.toUpperCase() : "");
type Props = {
  channel: "flight" | "payout";
  day: string;
  trip?: Trip;
  onBooked?: (r: Data) => void;
};
export function CheckoutPanel({ channel, day, trip, onBooked }: Props) {
  const flight = channel === "flight";
  const [options, configure] = useState<Data>(),
    [rows, history] = useState<Data[]>([]),
    [offers, setOffers] = useState<Data[]>(),
    [fare, choose] = useState<Data>(),
    [approval, review] = useState<Data>(),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  const lock = useRef(false);
  async function refresh() {
    const out = await run("history");
    history(out.rows.filter((x: Data) => x.channel === channel));
  }
  useEffect(() => {
    if (portable) return;
    let active = true;
    run("options")
      .then((o) => {
        if (active) {
          configure(o);
          if (o[channel])
            void refresh().catch(() =>
              say("Could not load activity. Check your provider account."),
            );
        }
      })
      .catch(() => {
        if (active) configure({});
      });
    return () => {
      active = false;
    };
  }, [channel]);
  const mode = options?.[channel];
  async function perform(fn: () => Promise<void>) {
    if (lock.current) return;
    wait(true);
    lock.current = true;
    say("");
    try {
      await fn();
    } catch (e) {
      say((e as Error).message || "Please check your connection.");
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  async function prepare(p: Data) {
    const r = await run("prepare", p);
    if (r.mode !== mode) throw Error("Account mode changed. Reopen checkout.");
    review({ ...r, input: p });
  }
  async function submit() {
    if (!approval || Date.now() >= approval.expires) {
      review(undefined);
      throw Error("Review expired. Start a fresh review.");
    }
    const { input, id } = approval;
    const ok = window.confirm(
      mode === "live"
        ? flight
          ? "Book and charge the Duffel balance at the displayed total now?"
          : "Send the reviewed UPI vendor payout now? Provider fees may apply."
        : "Submit this test transaction to the sandbox?",
    );
    if (!ok) return;
    review(undefined);
    choose(undefined);
    setOffers(undefined);
    try {
      const result = await run("confirm", {
        ...input,
        mode,
        id,
        approve: true,
      });
      say(
        result.state === "unknown"
          ? "Result uncertain. Check with the provider before taking further action."
          : "Provider status · " +
              result.state +
              (result.receipt ? " · " + result.receipt : ""),
      );
    } catch (e) {
      say(
        (e as Error).message +
          " Check activity and your provider before retrying.",
      );
    }
    try {
      await refresh();
    } catch {
      say("Could not refresh. Check provider records before retrying.");
    }
  }
  const provider = flight ? "Duffel" : "RazorpayX";
  const notice =
    "Airline fare and carriage terms apply. Duffel shares the passenger details with the airline to arrange the booking.";
  if (!mode)
    return (
      <details className="st-provider">
        <summary>
          {flight ? "Direct flight booking" : "Business UPI payouts"} ·{" "}
          {portable ? "Online only" : "Setup required"}
        </summary>
        <p>
          {flight
            ? "Direct checkout supports one adult on selected nonstop domestic flights in India. Train and bus tickets still use IRCTC and redBus."
            : "A business can send a payout to an approved vendor’s UPI ID. This does not settle a consumer utility bill automatically."}
        </p>
        <small>
          Requires a configured {provider} account on the private site or
          desktop server.{" "}
          {portable
            ? "This offline build does not contact a payment or travel server."
            : ""}{" "}
          Keep API keys out of this form.
        </small>
      </details>
    );
  const passenger = approval?.input.passenger;
  return (
    <section className="st-provider">
      <div className="v-kicker">
        {flight ? <Plane /> : <Wallet />}
        {provider} ·{" "}
        {mode === "test" ? "Sandbox · no real order" : "Live · real charges"}
      </div>
      {flight ? (
        <p>One adult · Direct Indian flights only. {notice}</p>
      ) : (
        <p>
          Send a vendor payment from the business account. Only use this for a
          vendor who accepts direct transfers. Provider fees may apply.
        </p>
      )}
      {!approval && flight && !fare && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              void perform(async () => {
                setOffers(undefined);
                const data = await run("search", values);
                setOffers(data.offers);
              });
            }}
          >
            <div className="v-fields">
              <label>
                From airport
                <input
                  placeholder="BLR"
                  name="from"
                  pattern="[A-Z]{3}"
                  defaultValue={airport(trip?.from || "")}
                  onInput={(e) =>
                    (e.currentTarget.value =
                      e.currentTarget.value.toUpperCase())
                  }
                  required
                />
              </label>
              <label>
                To airport
                <input
                  placeholder="DEL"
                  name="to"
                  pattern="[A-Z]{3}"
                  defaultValue={airport(trip?.to || "")}
                  onInput={(e) =>
                    (e.currentTarget.value =
                      e.currentTarget.value.toUpperCase())
                  }
                  required
                />
              </label>
              <label>
                Flight date
                <input
                  type="date"
                  name="day"
                  min={offset(day, 1)}
                  defaultValue={
                    trip?.day && trip.day > day ? trip.day : offset(day, 1)
                  }
                  required
                />
              </label>
            </div>
            <button className="secondary" disabled={busy}>
              Search direct flights
            </button>
          </form>
          {offers?.length === 0 && (
            <p>No supported fares found. Try a different route or date.</p>
          )}
          {offers?.map((f) => (
            <div key={f.offer} className="st-charge">
              <Price q={f} />
              <button
                disabled={busy}
                className="secondary"
                onClick={() => choose(f)}
              >
                Choose fare
              </button>
            </div>
          ))}
        </>
      )}
      {!approval && flight && fare && (
        <>
          <Price q={fare} />
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const p = Object.fromEntries(new FormData(e.currentTarget));
              void perform(() =>
                prepare({
                  channel,
                  from: fare.from,
                  to: fare.to,
                  day: fare.day,
                  offer: fare.offer,
                  passenger: p,
                }),
              );
            }}
          >
            <div className="v-fields">
              <label>
                Title
                <select name="title">
                  {["mr", "mrs", "ms", "miss", "dr"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Airline gender field
                <select name="gender" required>
                  <option value="">Select</option>
                  <option value="f">Female</option>
                  <option value="m">Male</option>
                </select>
              </label>
              <label>
                Given name
                <input name="given_name" maxLength={45} required />
              </label>
              <label>
                Family name
                <input name="family_name" maxLength={45} required />
              </label>
              <label>
                Birth date
                <input name="born_on" type="date" required />
              </label>
              <label>
                Email
                <input name="email" type="email" required />
              </label>
              <label>
                Phone with country code
                <input
                  name="phone_number"
                  type="tel"
                  placeholder="+91…"
                  required
                />
              </label>
            </div>
            <button disabled={busy} className="primary">
              Refresh price and review
            </button>
            <button
              type="button"
              className="text"
              disabled={busy}
              onClick={() => choose(undefined)}
            >
              Back to fares
            </button>
          </form>
        </>
      )}
      {!flight && !approval && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void perform(() =>
              prepare({
                channel,
                invoice: String(data.get("invoice")).trim(),
                amount: money(String(data.get("amount"))),
                account: data.get("account"),
              }),
            );
          }}
        >
          <label>
            Approved vendor
            <select name="account" required>
              {options?.accounts?.map((a: Data) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <div className="v-fields">
            <label>
              Invoice reference
              <input name="invoice" required maxLength={40} />
            </label>
            <label>
              Amount in ₹<input name="amount" inputMode="decimal" required />
            </label>
          </div>
          <button disabled={busy} className="secondary">
            Review vendor payout
          </button>
        </form>
      )}
      {approval && (
        <div className="v-review">
          <div className="v-kicker">
            <ShieldCheck />
            Verify final details
          </div>
          <Price q={approval.summary} />
          {passenger && (
            <>
              <p>
                {passenger.title} {passenger.given_name} {passenger.family_name}{" "}
                · {passenger.gender} · {passenger.born_on}
              </p>
              <p>
                {passenger.email} · {passenger.phone_number}
              </p>
              <small>
                Payment from your Duffel balance. Review the refreshed total,
                baggage and fare rules.
              </small>
            </>
          )}
          <small>
            Approval expires at{" "}
            {new Date(approval.expires).toLocaleTimeString()}
          </small>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void perform(submit)}
          >
            {mode === "test"
              ? "Confirm sandbox order"
              : flight
                ? "Confirm and pay for flight"
                : "Authorize vendor payout"}
          </button>
          <button
            className="text"
            disabled={busy}
            onClick={() => review(undefined)}
          >
            Cancel review
          </button>
        </div>
      )}
      {(busy || msg) && (
        <p className="v-notice" role="status">
          {busy ? "Contacting provider. Keep this screen open." : msg}
        </p>
      )}
      <div className="v-row">
        <h3>Activity</h3>
        <button
          className="text"
          disabled={busy}
          onClick={() => void perform(refresh)}
        >
          Reload activity
        </button>
      </div>
      {rows.slice(0, 15).map((r) => (
        <div key={r.id} className="st-charge">
          <b>
            {r.mode === "test" ? "TEST · " : ""}
            {r.state} ·{" "}
            {shortDate(new Date(r.created).toISOString().slice(0, 10))}
          </b>
          <Price q={r.summary} />
          {r.receipt && (
            <small>
              {flight ? "Booking reference" : "UTR"} · {r.receipt}
            </small>
          )}
          {flight && <small>{notice}</small>}
          <small>Reference · {r.remote || r.id}</small>
          {!r.remote && (
            <strong>Check with the provider. Do not re-submit.</strong>
          )}
          {r.remote && (
            <button
              className="text"
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  await run("status", { id: r.id });
                  await refresh();
                })
              }
            >
              Check provider status
            </button>
          )}
          {onBooked &&
            r.mode === "live" &&
            ["ticket issued", "reserved"].includes(r.state) && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => onBooked(r)}
              >
                Add to travel plans
              </button>
            )}
        </div>
      ))}
    </section>
  );
}
