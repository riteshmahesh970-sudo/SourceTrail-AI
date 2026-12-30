import { connections, usable } from "./connections.ts";
import { useState, useRef } from "react";
import { CalendarClock, ShieldCheck, Trash2 } from "lucide-react";
import {
  type Book,
  type Bill,
  money,
  rupees,
  bookKey,
  loadBook,
} from "./actions.ts";
import { billLink, duplicate, settle } from "./bills.ts";
import { native, isAndroid } from "./mobile.ts";
import { uid } from "./DayEditor.tsx";
import { shortDate } from "./dayIntent.ts";

const labels = {
  open: "Scheduled",
  checking: "Check with your bank",
  reported: "App reported success · verify with bank",
  failed: "App reported failure · check before retrying",
  cancelled: "App closed · check before retrying",
  recorded: "Recorded by you",
};
type Props = {
  book: Book;
  day: string;
  due: string;
  amount: string;
  save: (b: Book, msg?: string, persist?: boolean) => boolean;
  planner: (s: string) => void;
};
export function Bills({ book, day, due, amount, save, planner }: Props) {
  const [draft, review] = useState<Bill>(),
    [msg, say] = useState(""),
    [editing, edit] = useState<Bill>();
  const gate = useRef(false);
  const stored = draft && book.bills.find((y) => y.id === draft.id);
  function check(x: Bill) {
    if (duplicate(book, x))
      throw Error(
        "A similar bill is already saved. Check your scheduled bills and earlier attempts.",
      );
    if (stored && stored.state !== "open")
      throw Error("Check the earlier attempt first.");
    billLink(x);
  }
  function keep(x: Bill) {
    try {
      check(x);
      if (
        save(
          { ...book, bills: [x, ...book.bills.filter((y) => y.id !== x.id)] },
          "Bill saved. Nothing has been sent.",
          true,
        )
      ) {
        review(undefined);
        edit(undefined);
        say("Saved locally for " + shortDate(x.due) + ".");
      }
    } catch (e) {
      say((e as Error).message);
    }
  }
  function launch(x: Bill) {
    if (gate.current) return;
    gate.current = true;
    try {
      check(x);
      const phone = connections();
      if (phone && !usable(phone.upi))
        throw Error(
          "No compatible UPI app selected. Check Setup & apps before continuing.",
        );
      const ref = uid().replaceAll("-", "").slice(0, 32);
      const uri = billLink(x) + "&tr=" + ref;
      const sending: Bill = { ...x, state: "checking", ref };
      const current = loadBook(
        localStorage.getItem(bookKey) || JSON.stringify(book),
      );
      if (JSON.stringify(current) !== JSON.stringify(book))
        throw Error("Records changed. Reopen the bill.");
      if (
        !save(
          {
            ...book,
            bills: [sending, ...book.bills.filter((y) => y.id !== x.id)],
          },
          "Check the amount and recipient in your UPI app.",
          true,
        )
      )
        throw Error("Unable to save the attempt. No payment opened.");
      review(undefined);
      edit(undefined);
      say(
        "Verify the debit with your bank and the bill status with your biller before recording or retrying.",
      );
      if (isAndroid()) {
        if (native("pay", { url: uri, ref }) !== "ok")
          say(
            "Could not start another payment. Check for an open request and your installed UPI apps.",
          );
      } else {
        window.location.assign(uri);
      }
    } catch (e) {
      say((e as Error).message);
    } finally {
      gate.current = false;
    }
  }
  function record(x: Bill) {
    if (
      !confirm(
        "Did your bank confirm a debit of " +
          rupees(x.cents) +
          " to " +
          x.address +
          " and did the biller credit it? This records a local expense only.",
      )
    )
      return;
    try {
      if (save(settle(book, x.id, day, uid()), "Expense recorded once.", true))
        say(
          x.monthly
            ? "Expense saved. Next month’s bill is ready to review."
            : "Expense saved in Money.",
        );
    } catch (e) {
      say((e as Error).message);
    }
  }
  return (
    <>
      <p>
        Use a verified merchant UPI ID. Check whether your biller accepts a
        direct transfer. Never enter a PIN or OTP here.
      </p>
      {!draft && (
        <form
          key={editing?.id || "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              v = (key: string) => String(f.get(key) || "").trim();
            try {
              const x: Bill = {
                id: editing?.id || uid(),
                name: v("bill"),
                payee: v("payee"),
                address: v("address"),
                cents: money(v("cost")),
                due: v("due"),
                anchor:
                  editing?.due === v("due")
                    ? editing.anchor
                    : Number(v("due").slice(-2)),
                monthly: f.has("monthly"),
                state: "open",
                ref: "",
              };
              check(x);
              review(x);
              say("");
            } catch (err) {
              say((err as Error).message);
            }
          }}
        >
          <div className="v-fields">
            <label>
              Bill description
              <input
                name="bill"
                defaultValue={editing?.name}
                maxLength={70}
                required
              />
            </label>
            <label>
              Payee name
              <input
                name="payee"
                defaultValue={editing?.payee}
                maxLength={60}
                required
              />
            </label>
            <label>
              UPI ID
              <input
                name="address"
                defaultValue={editing?.address}
                autoComplete="off"
                placeholder="merchant@bank"
                maxLength={120}
                required
              />
            </label>
            <label>
              Amount in ₹
              <input
                name="cost"
                defaultValue={
                  editing ? (editing.cents / 100).toFixed(2) : amount
                }
                inputMode="decimal"
                required
              />
            </label>
            <label>
              Due date
              <input
                name="due"
                type="date"
                defaultValue={editing?.due || due}
                required
              />
            </label>
            <label className="v-toggle">
              <input
                type="checkbox"
                name="monthly"
                defaultChecked={editing?.monthly}
              />
              Repeat reminder monthly
            </label>
          </div>
          <div className="v-row">
            <button className="primary">Review payment</button>
            {editing && (
              <button
                type="button"
                className="text"
                onClick={() => {
                  edit(undefined);
                  say("");
                }}
              >
                Cancel edit
              </button>
            )}
          </div>
          <small>
            Saved on this device. Reminders never debit your bank account.
          </small>
        </form>
      )}
      {draft && (
        <div className="v-review">
          <div className="v-kicker">
            <ShieldCheck />
            Check before paying
          </div>
          <h3>
            {rupees(draft.cents)} · {draft.name}
          </h3>
          <p>
            {draft.payee} · <bdi>{draft.address}</bdi>
          </p>
          <small>
            Due {shortDate(draft.due)}{" "}
            {draft.monthly ? "· Monthly reminder" : ""}
          </small>
          <div className="v-row">
            <button className="primary" onClick={() => launch(draft)}>
              Open UPI app
            </button>
            <button className="secondary" onClick={() => keep(draft)}>
              Save bill
            </button>
            <button
              className="text"
              onClick={() => {
                edit(draft);
                review(undefined);
              }}
            >
              Edit details
            </button>
            <button
              className="text"
              onClick={() => {
                review(undefined);
                edit(undefined);
                say("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {msg && (
        <p role="status" className="v-notice">
          {msg}
        </p>
      )}
      {book.bills.length > 0 && (
        <>
          <hr />
          <div className="v-kicker">
            <CalendarClock />
            Bills & attempts
          </div>
        </>
      )}
      {[...book.bills]
        .sort(
          (a, b) =>
            Number(a.state === "recorded") - Number(b.state === "recorded") ||
            a.due.localeCompare(b.due),
        )
        .map((x) => (
          <div key={x.id} className="st-charge">
            <div className="v-row">
              <b>
                {x.name} · {rupees(x.cents)}
              </b>
              <span>{shortDate(x.due)}</span>
            </div>
            <small>
              {x.payee} · <bdi>{x.address}</bdi>
              {x.monthly ? " · Monthly" : ""}
            </small>
            <strong>{labels[x.state]}</strong>
            {x.ref && <small>App reference · {x.ref}</small>}
            <div className="v-chips">
              {x.state === "open" ? (
                <>
                  <button
                    onClick={() => {
                      review(x);
                      say("");
                    }}
                  >
                    Review bill
                  </button>
                  <button
                    onClick={() =>
                      planner(
                        "Pay " + x.name + " ₹" + x.cents / 100 + " on " + x.due,
                      )
                    }
                  >
                    Plan
                  </button>
                </>
              ) : (
                x.state !== "recorded" && (
                  <>
                    <button onClick={() => record(x)}>
                      I verified payment
                    </button>
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "Has your bank confirmed no debit and no pending transfer? Reopen only after confirming both.",
                          )
                        ) {
                          save(
                            {
                              ...book,
                              bills: book.bills.map((y) =>
                                y === x ? { ...y, state: "open", ref: "" } : y,
                              ),
                            },
                            "Reopened for review.",
                            true,
                          );
                          say("");
                        }
                      }}
                    >
                      Bank confirmed no debit
                    </button>
                  </>
                )
              )}
              {(x.state === "open" || x.state === "recorded") && (
                <button
                  aria-label={"Remove bill " + x.name}
                  onClick={() => {
                    if (
                      confirm(
                        "Remove this bill? Existing expenses stay in Money.",
                      )
                    ) {
                      save(
                        { ...book, bills: book.bills.filter((y) => y !== x) },
                        "Removed.",
                        true,
                      );
                      if (draft?.id === x.id || editing?.id === x.id) {
                        review(undefined);
                        edit(undefined);
                      }
                    }
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          </div>
        ))}
    </>
  );
}
