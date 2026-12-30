import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Download,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  CalendarPlus,
  MessageCircle,
  Wallet,
  Flashlight,
  CheckCircle2,
} from "lucide-react";
import { native, isAndroid } from "./mobile.ts";
import { local, api, portable, runtime } from "./ui.tsx";
import { run as checkout } from "./CheckoutPanel.tsx";
import {
  appNames,
  connections,
  emailForPlan,
  storeAddress,
  usable,
  type Kind,
} from "./connections.ts";

const kinds = Object.keys(appNames) as Kind[];
const icons = {
  email: Mail,
  chat: MessageCircle,
  calendar: CalendarPlus,
  upi: Wallet,
};
const steps = ["Preferences", "Apps", "Review"];
const apk = "SourceTrail-V9.apk";
function Services() {
  const [result, set] = useState<string[][]>([]),
    [loading, wait] = useState(false);
  async function check() {
    wait(true);
    const items: string[][] = [];
    if (local) {
      try {
        const s = await api("/api/setup/status", {}, undefined, 5000);
        const config = (v: boolean) => (v ? "Configured" : "Off");
        items.push(
          ["Direct email", config(s.email)],
          ["WhatsApp Business", config(s.whatsapp)],
          [
            "Local AI",
            (
              {
                available: "Model found",
                missing: "Model missing",
                unreachable: "No response",
                off: "Off",
              } as Record<string, string>
            )[s.model] || "Unknown",
          ],
        );
      } catch {
        items.push(["Desktop services", "Check failed"]);
      }
    }
    try {
      const s = await checkout("options");
      const mode = (m: string) =>
        m === "test"
          ? "Test mode"
          : m === "live"
            ? "Live configured"
            : m === null
              ? "Off"
              : "Unknown";
      items.push(
        ["Direct flights", mode(s.flight)],
        ["Business payouts", mode(s.payout)],
      );
    } catch {
      items.push(["Checkout", "Check failed"]);
    }
    set(items);
    wait(false);
  }
  if (portable) return null;
  return (
    <div className="su-group">
      <div className="v-row">
        <b>Optional server tools</b>
        <button className="text" disabled={loading} onClick={check}>
          <RefreshCw />
          {loading ? "Checking…" : "Check services"}
        </button>
      </div>
      <small>
        Checks configuration{local ? " and looks for your local model" : ""}. No
        message, booking or payment is submitted. Provider sign-in and delivery
        are untested.
      </small>
      <div aria-live="polite">
        {result.map(([title, label]) => (
          <div className="su-status" key={title}>
            <span>{title}</span>
            <b>{label}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

function DownloadApp() {
  const [info, set] = useState<{ name: string; sha256: string } | null>(null);
  useEffect(() => {
    if (runtime !== "web") return;
    const controller = new AbortController();
    fetch("/download/manifest.json", {
      redirect: "error",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.name === apk && /^[0-9a-f]{64}$/.test(data.sha256)) set(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  if (!info) return null;
  return (
    <div className="su-package">
      <a className="secondary" href={"/download/" + apk} download={apk}>
        <Download />
        Android preview
      </a>
      <details>
        <summary>Check this APK</summary>
        <small>
          Android 9+ · Separate test installation. Back up your old records
          before switching. SHA-256
        </small>
        <code>{info.sha256}</code>
      </details>
    </div>
  );
}

type Props = {
  alias: string;
  language: string;
  clock: string;
  running: boolean;
  temporary: boolean;
  preferences: (alias: string, language: string) => boolean;
  enable: (time: string) => string;
  disable: () => void;
  exit: (destination?: "plan" | "studio" | "models") => void;
};
export function Setup(p: Props) {
  const android = isAndroid();
  const [step, move] = useState(0),
    [name, rename] = useState(p.alias),
    [lang, choose] = useState(p.language);
  const [choice, time] = useState<string>(),
    clock = choice ?? p.clock,
    [phone, set] = useState(connections),
    [note, say] = useState("");
  const [address, email] = useState(emailForPlan),
    [typed, type] = useState("");
  const top = useRef<HTMLHeadingElement>(null);
  function read() {
    if (android) {
      const s = connections();
      set(s);
      email(s?.address || "");
    } else email(emailForPlan());
  }
  useEffect(() => {
    function received(ev: Event) {
      const d = (ev as CustomEvent).detail;
      if (d?.message) say(d.message);
      if (d?.enabled)
        say("Alerts enabled. Use Test alert to check your phone.");
      if (d?.refresh || d?.enabled) read();
    }
    window.addEventListener("st-native", received);
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("st-native", received);
      window.removeEventListener("focus", read);
    };
  }, []);
  useEffect(() => {
    if (step > 0) top.current?.focus({ preventScroll: true });
  }, [step]);
  function to(n: number) {
    if (step === 0 && n > 0 && !p.preferences(name.trim(), lang)) {
      say("Could not save these settings. Reopen setup or skip for now.");
      return;
    }
    move(n);
    say("");
    read();
    top.current?.scrollIntoView({ block: "center" });
  }
  function request(op: string, msg: string, data: object = {}) {
    const r = native(op, data);
    say(
      r === "ok"
        ? msg
        : r === "permission"
          ? "Choose whether to allow this on Android."
          : "Could not open that option. Check your installed apps and permissions.",
    );
    read();
  }
  function saveAddress(value: string) {
    try {
      storeAddress(value);
      email(value.trim());
      type("");
      say(value ? "Address saved on this device." : "Address removed.");
    } catch (e) {
      say((e as Error).message);
    }
  }
  const ready = phone ? kinds.filter((k) => usable(phone[k])).length : 0;
  return (
    <section aria-label="Setup and connections" className="v-hub su-wrap">
      <div className="v-card su-card">
        <div className="v-row su-heading">
          <span className="v-kicker">
            <SlidersHorizontal /> Quick setup
          </span>
          <button className="text" onClick={() => p.exit()}>
            {step === 2 ? "Close" : "Skip for now"}
            <ChevronRight />
          </button>
        </div>
        <ol className="su-steps">
          {steps.map((s, i) => (
            <li
              key={s}
              className={i <= step ? "su-on" : ""}
              aria-current={step === i ? "step" : undefined}
            >
              {i < step ? <Check /> : <span>0{i + 1}</span>}
              {s}
            </li>
          ))}
        </ol>
        <h2 ref={top} tabIndex={-1}>
          {["Make it yours", "Choose your apps", "Ready to start"][step]}
        </h2>
        {p.temporary && (
          <p className="v-notice">
            Browser storage is unavailable. Preferences may be lost when you
            close this page.
          </p>
        )}
        {step === 0 && (
          <>
            <p>
              Start with the essentials. You can change these choices in{" "}
              <strong>Setup &amp; apps</strong> anytime.
            </p>
            <div className="su-pair">
              <label>
                First name · optional
                <input
                  value={name}
                  maxLength={40}
                  autoComplete="given-name"
                  placeholder="What should we call you?"
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <label>
                Voice language
                <select value={lang} onChange={(e) => choose(e.target.value)}>
                  <option value="en-IN">English</option>
                  <option value="hi-IN">हिन्दी</option>
                  <option value="kn-IN">ಕನ್ನಡ</option>
                </select>
              </label>
            </div>
            <small>
              Continue saves preferences on this device. Permissions and app
              changes take effect immediately.
            </small>
            {android ? (
              <div className="su-group">
                <div className="v-row">
                  <b>
                    <Bell /> Daily alerts
                  </b>
                  <span className="su-pill">
                    {p.running ? "On · " + p.clock : "Off"}
                  </span>
                </div>
                <small>
                  Get your daily plan and reminders for trips and bills. Details
                  may appear on your lock screen. Android can delay alerts.
                </small>
                <div className="su-pair su-controls">
                  <label>
                    Briefing time
                    <input
                      type="time"
                      value={clock}
                      onChange={(e) => time(e.target.value)}
                    />
                  </label>
                  <button
                    className="secondary"
                    disabled={!clock}
                    onClick={() => {
                      say(p.enable(clock));
                      read();
                    }}
                  >
                    {p.running ? "Update time" : "Enable alerts"}
                  </button>
                </div>
                {p.running && (
                  <div className="v-row">
                    <button
                      className="text"
                      onClick={() =>
                        request(
                          "testAlert",
                          "Test requested. Check your notifications.",
                        )
                      }
                    >
                      Test alert
                    </button>
                    <button
                      className="text"
                      onClick={() => {
                        p.disable();
                        say("Alerts turned off. Agenda file updates stopped.");
                        read();
                      }}
                    >
                      Disable alerts
                    </button>
                  </div>
                )}
                {phone?.flash && (
                  <div className="su-group">
                    <div className="v-row">
                      <b>
                        <Flashlight /> Flashlight
                      </b>
                      {phone.camera ? (
                        <span className="su-pill">Permission granted</span>
                      ) : (
                        <button
                          className="text"
                          onClick={() =>
                            request("allowFlash", "Camera permission allowed.")
                          }
                        >
                          Allow flashlight
                        </button>
                      )}
                    </div>
                    <small>
                      Optional camera permission lets you switch the torch on or
                      off.
                    </small>
                  </div>
                )}
                {phone && (
                  <small>
                    Notification permission ·{" "}
                    {phone.notifications ? "Allowed" : "Off"}
                  </small>
                )}
                <button
                  className="text"
                  onClick={() =>
                    request(
                      "appSettings",
                      "Check your phone permissions, then return here.",
                    )
                  }
                >
                  Android settings <ChevronRight />
                </button>
              </div>
            ) : (
              <div className="su-group">
                <b>
                  <Smartphone /> {local ? "Desktop" : "Browser"} mode
                </b>
                <small>
                  Plan, draft and build here. Use the Android app for background
                  alerts, the account picker and device controls.
                </small>
                <DownloadApp />
              </div>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <p>
              {android
                ? "Pick where to review each action. Sign in inside your chosen apps."
                : "Open drafts in your usual email or WhatsApp app. Your browser can’t check which apps are installed."}
            </p>
            <div className="su-group">
              <b>
                <Mail /> My agenda address
              </b>
              <small>
                Optional recipient for “Email my plan”. Only the address is
                saved here. Your inbox stays private.
              </small>
              {address && (
                <div className="v-row">
                  <bdi>{address}</bdi>
                  <button
                    className="text"
                    onClick={() =>
                      android
                        ? request("forgetAccount", "Address removed.")
                        : saveAddress("")
                    }
                  >
                    Forget address
                  </button>
                </div>
              )}
              {android ? (
                <button
                  className="secondary"
                  onClick={() =>
                    request("chooseAccount", "Select an address or cancel.")
                  }
                >
                  {address ? "Change Google address" : "Choose Google address"}
                </button>
              ) : (
                <form
                  className="su-pair su-controls"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveAddress(typed);
                  }}
                >
                  <label>
                    Email address
                    <input
                      type="email"
                      maxLength={200}
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={typed}
                      onChange={(e) => type(e.target.value)}
                    />
                  </label>
                  <button className="secondary" disabled={!typed.trim()}>
                    Save address
                  </button>
                </form>
              )}
            </div>
            {android && (
              <div className="su-group">
                <div className="v-row">
                  <b>Installed apps</b>
                  <button
                    className="text"
                    onClick={() => {
                      read();
                      say("App list refreshed.");
                    }}
                  >
                    <RefreshCw />
                    Refresh apps
                  </button>
                </div>
                <small>
                  App detection cannot verify your login. Use a payment app you
                  trust and confirm each payment there.
                </small>
                {phone ? (
                  <div className="su-pair">
                    {kinds.map((k) => {
                      const c = phone[k],
                        Icon = icons[k],
                        missing = c.selected && !usable(c);
                      return (
                        <label key={k}>
                          <b>
                            <Icon />
                            {appNames[k]}
                          </b>
                          <select
                            aria-label={appNames[k] + " app"}
                            disabled={!c.apps.length && !c.selected}
                            value={c.selected}
                            onChange={(e) =>
                              request("chooseApp", "App choice saved.", {
                                kind: k,
                                id: e.target.value,
                              })
                            }
                          >
                            <option value="">
                              {c.apps.length
                                ? "Android default · " +
                                  c.apps.length +
                                  " found"
                                : "No app detected"}
                            </option>
                            {missing && (
                              <option disabled value={c.selected}>
                                Unavailable · change app
                              </option>
                            )}
                            {c.apps.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.label} ({a.id})
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <small role="alert">
                    Couldn’t check installed apps. Refresh or continue without
                    choosing defaults.
                  </small>
                )}
              </div>
            )}
            <Services />
          </>
        )}
        {step === 2 && (
          <>
            <p>
              {name.trim() ? name.trim() + ", your" : "Your"} planner, budget,
              research tools and code studio are ready to use.
            </p>
            <div className="su-group">
              <div className="su-status">
                <span>Local tools</span>
                <b>
                  <CheckCircle2 />
                  Ready
                </b>
              </div>
              <div className="su-status">
                <span>Daily alerts</span>
                <b>
                  {android
                    ? p.running
                      ? "On · " + p.clock
                      : "Off"
                    : "Android only"}
                </b>
              </div>
              <div className="su-status">
                <span>Agenda recipient</span>
                <b>{address ? "Saved" : "Enter per draft"}</b>
              </div>
              {android && (
                <div className="su-status">
                  <span>Compatible apps</span>
                  <b>{phone ? ready + " of 4 categories" : "Unavailable"}</b>
                </div>
              )}
            </div>
            <div className="su-group">
              <b>
                <ShieldCheck /> You approve every action
              </b>
              <small>
                Send messages and confirm travel or UPI in the relevant app.
                Direct services need a configured host. A draft or reminder
                never completes a purchase.
              </small>
            </div>
            <div className="v-chips">
              <button onClick={() => p.exit("models")}>Choose a model</button>
              <button onClick={() => p.exit("plan")}>Plan my day</button>
              <button onClick={() => p.exit("studio")}>Open code studio</button>
            </div>
          </>
        )}
        {note && (
          <p className="v-notice" role="status">
            {note}
          </p>
        )}
        <div className="v-row su-footer">
          {step > 0 && (
            <button className="text" onClick={() => to(step - 1)}>
              <ArrowLeft />
              Back
            </button>
          )}
          <button
            className="primary"
            onClick={() => (step === 2 ? p.exit() : to(step + 1))}
          >
            {["Continue", "Review setup", "Start using SourceTrail"][step]}
            <ArrowRight />
          </button>
        </div>
      </div>
    </section>
  );
}
