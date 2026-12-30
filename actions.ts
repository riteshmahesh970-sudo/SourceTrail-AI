import { keyOf, validDay } from "./dayIntent.ts";
export const channels = ["Email", "WhatsApp"] as const;
export type Message = {
  channel: (typeof channels)[number];
  recipient: string;
  subject: string;
  body: string;
};
export type TicketKind = "Train" | "Bus" | "Flight";
export const devices = [
  "Camera",
  "Clock",
  "Wi-Fi",
  "Bluetooth",
  "Calendar",
  "Calculator",
  "Settings",
  "Maps",
  "Timer",
  "Flashlight on",
  "Flashlight off",
] as const;
export const desks = [
  "Personal",
  "Messages",
  "Money",
  "Business",
  "Travel",
  "Payments",
  "Devices",
  "Automation",
  "Studio",
  "Planner",
  "Opportunities",
] as const;
export type Tool = (typeof desks)[number];
export type Entry = {
  id: string;
  kind: "income" | "expense";
  name: string;
  category: string;
  cents: number;
  day: string;
};
export type Stock = {
  id: string;
  name: string;
  quantity: number;
  threshold: number;
};
export type Client = { id: string; name: string; day: string; note: string };
export type Trip = {
  id: string;
  kind: TicketKind;
  from: string;
  to: string;
  day: string;
  confirmed: boolean;
  reference?: string;
  departure?: string;
  order?: string;
};
export type Bill = {
  id: string;
  name: string;
  address: string;
  payee: string;
  cents: number;
  due: string;
  monthly: boolean;
  anchor: number;
  ref: string;
  state: "open" | "checking" | "reported" | "failed" | "cancelled" | "recorded";
};
export type Book = {
  budget: number;
  ledger: Entry[];
  stock: Stock[];
  clients: Client[];
  trips: Trip[];
  bills: Bill[];
  goals: string[];
  remember: boolean;
  alias: string;
  language: string;
};
export const blankBook = (): Book => ({
  budget: 0,
  ledger: [],
  stock: [],
  clients: [],
  trips: [],
  bills: [],
  goals: [],
  remember: false,
  alias: "",
  language: "en-IN",
});
export const bookKey = "sourcetrail-v8-book";
export function money(s: string) {
  if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(s.trim()))
    throw Error("Enter a positive amount, up to two decimals.");
  const [whole, part = ""] = s.trim().split("."),
    paise = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  if (paise <= 0) throw Error("Enter an amount above zero.");
  return paise;
}
export const rupees = (c: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(c / 100);
export function totals(b: Book, month: string) {
  let income = 0,
    spend = 0;
  const groups: Record<string, number> = Object.create(null);
  for (const e of b.ledger.filter((x) => x.day.slice(0, 7) === month)) {
    if (e.kind === "income") income += e.cents;
    else {
      spend += e.cents;
      groups[e.category] = (groups[e.category] || 0) + e.cents;
    }
  }
  return {
    income,
    spend,
    net: income - spend,
    left: b.budget - spend,
    groups: Object.entries(groups).sort((a, b) => b[1] - a[1]),
  };
}
export function loadBook(text: string): Book {
  const b: Book = JSON.parse(text);
  if (b && typeof b === "object" && b.bills === undefined) b.bills = [];
  const line = (v: unknown, max = 80) =>
    typeof v === "string" && v.length <= max;
  const id = (x: { id: string }) =>
    x && line(x.id, 60) && /^[A-Za-z0-9-]+$/.test(x.id);
  const quantity = (n: number, max = 99999999) =>
    Number.isSafeInteger(n) && n >= 0 && n <= max;
  const ids = new Set<string>();
  if (
    !b ||
    !quantity(b.budget, 99999999999) ||
    typeof b.remember !== "boolean" ||
    !line(b.alias, 40) ||
    !["en-IN", "hi-IN", "kn-IN"].includes(b.language) ||
    ![b.ledger, b.stock, b.clients, b.trips, b.bills, b.goals].every(
      (a) => Array.isArray(a) && a.length <= 1000,
    ) ||
    ![...b.ledger, ...b.stock, ...b.clients, ...b.trips, ...b.bills].every(
      (v) => id(v) && !ids.has(v.id) && ids.add(v.id),
    ) ||
    !b.goals.every((v) => line(v, 160)) ||
    !b.ledger.every(
      (e) =>
        line(e.name) &&
        line(e.category) &&
        ["income", "expense"].includes(e.kind) &&
        validDay(e.day) &&
        quantity(e.cents, 99999999999) &&
        e.cents > 0,
    ) ||
    !b.stock.every(
      (s) => line(s.name) && quantity(s.quantity) && quantity(s.threshold),
    ) ||
    !b.clients.every(
      (c) => line(c.name) && line(c.note, 160) && validDay(c.day),
    ) ||
    !b.trips.every(
      (t) =>
        line(t.from) &&
        line(t.to) &&
        ["Train", "Bus", "Flight"].includes(t.kind) &&
        validDay(t.day) &&
        (t.reference === undefined || line(t.reference, 48)) &&
        (t.order === undefined || line(t.order, 90)) &&
        (t.departure === undefined ||
          t.departure === "" ||
          (typeof t.departure === "string" &&
            /^([01]\d|2[0-3]):[0-5]\d$/.test(t.departure))) &&
        typeof t.confirmed === "boolean",
    ) ||
    !b.bills.every(
      (x) =>
        line(x.name, 70) &&
        line(x.payee, 60) &&
        line(x.address, 120) &&
        quantity(x.cents, 99999999999) &&
        x.cents > 0 &&
        validDay(x.due) &&
        typeof x.monthly === "boolean" &&
        quantity(x.anchor, 31) &&
        x.anchor > 0 &&
        line(x.ref, 35) &&
        (x.state === "open"
          ? x.ref === ""
          : /^[a-zA-Z0-9]{12,35}$/.test(x.ref)) &&
        [
          "open",
          "checking",
          "reported",
          "failed",
          "cancelled",
          "recorded",
        ].includes(x.state) &&
        !!upi(x.address, x.payee, (x.cents / 100).toFixed(2), x.name),
    )
  )
    throw Error("Check your records and limits. Up to 1,000 per list.");
  return b;
}
export function briefToday(b: Book, day = keyOf(new Date())) {
  const low = b.stock.filter((x) => x.quantity <= x.threshold),
    due = b.clients.filter((c) => c.day <= day);
  const bills = b.bills.filter(
    (x) => x.state !== "recorded" && (x.due <= day || x.state !== "open"),
  );
  const trips = b.trips.filter((t) => !t.confirmed && t.day >= day);
  const balance = totals(b, day.slice(0, 7));
  return {
    low,
    due,
    balance,
    summary: [
      bills.length ? bills.length + " bills to review" : "",
      trips.length ? trips.length + " unbooked trips" : "",
      b.goals[0] && "Focus on " + b.goals[0],
      b.budget
        ? balance.left >= 0
          ? rupees(balance.left) + " left in your monthly budget"
          : rupees(-balance.left) + " over your monthly budget"
        : "",
      low.length ? low.length + " items to restock" : "",
      due.length ? due.length + " customer follow-ups due" : "",
    ]
      .filter(Boolean)
      .join(". "),
  };
}
const intents: [Tool, RegExp][] = [
  [
    "Studio",
    /\b(build|develop|create (?:an? )?(?:app|website)|coding|frontend|backend|studio|web app)\b|वेबसाइट|कोड|ವೆಬ್/,
  ],
  ["Messages", /\b(email|e-mail|whatsapp|message|mail)\b|ईमेल|संदेश|ಸಂದೇಶ|ಮೇಲ್/],
  [
    "Travel",
    /\b(ticket|tickets|train|bus|flight|travel|trip)\b|टिकट|यात्रा|ಟಿಕೆಟ್|ಪ್ರಯಾಣ/,
  ],
  ["Payments", /\b(upi|pay|payments?|bills?)\b|भुगतान|ಪಾವತಿ/],
  [
    "Money",
    /\b(budget|spent|income|expense|expenses|money|balance)\b|खर्च|बजट|ಬಜೆಟ್|ಖರ್ಚು/,
  ],
  [
    "Business",
    /\b(stock|inventory|follow-up|client|customer|restock|business)\b|दुकान|ग्राहक|ಅಂಗಡಿ|ಗ್ರಾಹಕ/,
  ],
  [
    "Devices",
    /\b(camera|clock|wi-?fi|bluetooth|settings|maps|directions|timer|torch|flashlight|calculator|calendar)\b|कैमरा|कैमरा खोलो|ಕ್ಯಾಮೆರಾ/,
  ],
  [
    "Automation",
    /\b(automation|alerts|reminders|automate|digest)\b|अलर्ट|ಎಚ್ಚರಿಕೆ/,
  ],
  [
    "Opportunities",
    /\b(job|jobs|scholarship|internships?|opportunities|notices?)\b|नौकरी|ಉದ್ಯೋಗ/,
  ],
  ["Personal", /\b(goal|goals|remember|memory|profile|personal)\b|लक्ष्य|ಗುರಿ/],
  [
    "Planner",
    /\b(appointment|plan|schedule|remind|tasks?|today|tomorrow|routine)\b|योजना|ಯೋಜನೆ/,
  ],
];
export function route(raw: string) {
  const prompt = raw.trim().slice(0, 600),
    q = prompt.toLowerCase();
  const tool = intents.find(([, pattern]) => pattern.test(q))?.[0];
  const msg: Message = {
    channel: /whatsapp/.test(q) ? "WhatsApp" : "Email",
    recipient:
      prompt.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\+?\d{8,15}/)?.[0] || "",
    subject: "",
    body:
      prompt.match(/(?:saying|about|message:|body:|:\s)\s*(.+)/i)?.[1] || "",
  };
  const amount =
    prompt.match(
      /(?:₹|rs\.?\s*|pay\s+|spent\s+|amount\s+)(\d+(?:\.\d{1,2})?)\b/i,
    )?.[1] || "";
  const places = prompt.match(
    /from\s+(.+?)\s+to\s+(.+?)(?:\s+(?:on|today|tomorrow|next|at)\b|$)/i,
  );
  return {
    tool,
    prompt,
    msg,
    amount,
    from: places?.[1] || "",
    to: places?.[2] || "",
    kind: (/flight/.test(q)
      ? "Flight"
      : /\bbus\b/.test(q)
        ? "Bus"
        : "Train") as TicketKind,
  };
}
const validLine = (v: string, max: number) =>
  !!v.trim() &&
  v.length <= max &&
  !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v);
export function compose(m: Message) {
  const rec = m.recipient.trim();
  if (
    !validLine(rec, 200) ||
    !m.body.trim() ||
    m.body.length > 1200 ||
    /[\x00-\x08\x0b-\x1f\x7f]/.test(m.body.replaceAll("\r\n", "\n"))
  )
    throw Error("Check the recipient and message (up to 1,200 characters).");
  const body = encodeURIComponent(m.body);
  if (m.channel === "WhatsApp") {
    const phone = rec.replace(/[\s()-]/g, "").replace(/^\+/, "");
    if (!/^[1-9]\d{7,14}$/.test(phone))
      throw Error("Use an international number including the country code.");
    return "https://wa.me/" + phone + "?text=" + body;
  }
  if (
    !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(rec) ||
    !validLine(m.subject, 140)
  )
    throw Error("Check the email address and subject.");
  return (
    "mailto:" +
    rec +
    "?subject=" +
    encodeURIComponent(m.subject) +
    "&body=" +
    body
  );
}
export function upi(
  payee: string,
  name: string,
  amount: string,
  label: string,
) {
  if (
    !/^[a-z0-9._-]{2,80}@[a-z0-9.-]{2,40}$/i.test(payee) ||
    !validLine(name, 60) ||
    !validLine(label, 70)
  )
    throw Error("Check the UPI address, payee name and bill description.");
  const total = money(amount);
  return (
    "upi://pay?pa=" +
    encodeURIComponent(payee) +
    "&pn=" +
    encodeURIComponent(name) +
    "&am=" +
    (total / 100).toFixed(2) +
    "&cu=INR&tn=" +
    encodeURIComponent(label)
  );
}
export function ticket(t: Trip, today: string) {
  if (
    !validLine(t.from, 80) ||
    !validLine(t.to, 80) ||
    t.from.trim().toLowerCase() === t.to.trim().toLowerCase() ||
    !validDay(t.day) ||
    t.day < today
  )
    throw Error("Choose two different places and a current or future date.");
  const url = {
    Train: "https://www.irctc.co.in/nget/train-search",
    Bus: "https://www.redbus.in/",
    Flight:
      "https://www.google.com/travel/flights?q=" +
      encodeURIComponent(
        "Flights from " + t.from + " to " + t.to + " on " + t.day,
      ),
  }[t.kind];
  if (!url) throw Error("Choose a provider.");
  return url;
}
