import { bookKey, compose, type Message } from "./actions.ts";
import { niceTime, dateOf } from "./dayIntent.ts";
import { type Slot } from "./dayPlan.ts";
import { native, isAndroid } from "./mobile.ts";

export const welcomeKey = "sourcetrail-welcome-82";
const addressKey = "sourcetrail-agenda-address";
export const appNames = {
  email: "Email",
  chat: "WhatsApp",
  calendar: "Calendar",
  upi: "UPI",
};
export type Kind = keyof typeof appNames;
type Handler = { selected: string; apps: { id: string; label: string }[] };
export type Connections = Record<Kind, Handler> & {
  address: string;
  flash: boolean;
  camera: boolean;
  notifications: boolean;
};
export function firstVisit() {
  if (location.hash) return location.hash === "#setup";
  try {
    return (
      !localStorage.getItem(welcomeKey) &&
      !localStorage.getItem(bookKey) &&
      !localStorage.getItem("sourcetrail-daily-1")
    );
  } catch {
    return false;
  }
}
export function dismissSetup() {
  if (location.hash === "#setup")
    try {
      history.replaceState(null, "", location.pathname + location.search);
    } catch {}
  try {
    localStorage.setItem(welcomeKey, "seen");
  } catch {}
}
export function connections(): Connections | undefined {
  if (!isAndroid()) return;
  try {
    const s = JSON.parse(native("connections"));
    if (
      Object.keys(appNames).every(
        (k) => Array.isArray(s?.[k]?.apps) && typeof s[k].selected === "string",
      ) &&
      typeof s.address === "string"
    )
      return s;
  } catch {}
}
export function usable(choice: Handler) {
  return choice.selected
    ? choice.apps.some((x) => x.id === choice.selected)
    : choice.apps.length > 0;
}
export function emailForPlan() {
  if (isAndroid()) return connections()?.address || "";
  try {
    return localStorage.getItem(addressKey) || "";
  } catch {
    return "";
  }
}
export function storeAddress(value: string) {
  const address = value.trim();
  if (isAndroid()) throw Error("Choose your address on Android.");
  if (address)
    compose({
      channel: "Email",
      recipient: address,
      subject: "Agenda",
      body: "Today",
    });
  try {
    if (address) localStorage.setItem(addressKey, address);
    else localStorage.removeItem(addressKey);
  } catch {
    throw Error(
      "Your browser blocked storage. Enter the address in each draft.",
    );
  }
}
export function agendaDraft(
  day: string,
  slots: Slot[],
  recipient: string,
): Message {
  let body = "My schedule for " + day;
  const items = slots.filter((s) => !s.clash);
  for (const [i, s] of items.entries()) {
    const line =
      "\n" + niceTime(s.start) + " – " + niceTime(s.end) + "   " + s.task.title;
    if ((body + line).length > 1160) {
      body += "\n" + (items.length - i) + " more in SourceTrail.";
      break;
    }
    body += line;
  }
  if (!items.length) body += "\nNo scheduled tasks yet.";
  return { channel: "Email", recipient, subject: "My day · " + day, body };
}
export function calendarEntry(day: string, s: Slot) {
  function instant(minutes: number) {
    const when = dateOf(day);
    when.setHours(0, minutes, 0, 0);
    if (when.getHours() * 60 + when.getMinutes() !== minutes % 1440)
      throw Error(
        "This time crosses a clock change. Set the calendar entry manually.",
      );
    return when.getTime();
  }
  if (s.clash || s.end <= s.start)
    throw Error("Resolve the scheduling conflict first.");
  return { title: s.task.title, start: instant(s.start), end: instant(s.end) };
}
