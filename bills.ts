import { type Bill, type Book, upi } from "./actions.ts";
import { keyOf, dateOf } from "./dayIntent.ts";

export function billLink(x: Bill) {
  if (x.state !== "open")
    throw Error("Check the earlier attempt before paying again.");
  return upi(x.address, x.payee, (x.cents / 100).toFixed(2), x.name);
}
export function duplicate(b: Book, x: Bill) {
  return b.bills.some(
    (y) =>
      y.id !== x.id &&
      y.address.toLowerCase() === x.address.toLowerCase() &&
      ((y.due === x.due &&
        y.name.trim().toLowerCase() === x.name.trim().toLowerCase()) ||
        (y.cents === x.cents && y.state !== "recorded" && y.state !== "open")),
  );
}
/** App callbacks are advisory, even if an arbitrary handler returns SUCCESS. */
export function returned(b: Book, ref: string, status: unknown): Book {
  const x = b.bills.find((x) => x.ref === ref && x.state === "checking");
  if (
    !x ||
    !ref ||
    !(status === "reported" || status === "cancelled" || status === "failed")
  )
    return b;
  return {
    ...b,
    bills: b.bills.map((y) => (y === x ? { ...y, state: status } : y)),
  };
}
export function settle(b: Book, id: string, day: string, nextID: string): Book {
  const x = b.bills.find((y) => y.id === id);
  if (!x || x.state === "recorded" || x.state === "open")
    throw Error("Check the selected bill.");
  const bills = b.bills.map((y) =>
    y === x ? { ...y, state: "recorded" as const } : y,
  );
  if (x.monthly) {
    const d = dateOf(x.due);
    d.setMonth(d.getMonth() + 2, 0);
    d.setDate(Math.min(d.getDate(), x.anchor));
    const next = {
      ...x,
      id: nextID,
      due: keyOf(d),
      state: "open" as const,
      ref: "",
    };
    if (
      !bills.some(
        (y) =>
          y.due === next.due && y.address === x.address && y.name === x.name,
      )
    )
      bills.unshift(next);
  }
  return {
    ...b,
    bills,
    ledger: [
      {
        kind: "expense",
        category: "Bills",
        id: "bill-" + x.id,
        name: x.name,
        cents: x.cents,
        day,
      },
      ...b.ledger,
    ],
  };
}
