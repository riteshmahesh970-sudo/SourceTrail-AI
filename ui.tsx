import { saveBytes, isAndroid } from "./mobile.ts";
import React, { useContext, useState, useRef, useEffect } from "react";
import {
  Bookmark,
  BookmarkCheck,
  MapPin,
  Clock3,
  ShieldCheck,
  ExternalLink,
  Volume2,
  CalendarPlus,
  X,
  Printer,
  Download,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { type Entry, guides, collected } from "./catalog.ts";
import {
  type Profile,
  valid,
  check,
  simulate,
  bounded,
  calendar,
} from "./matching.ts";
import { schedule } from "./review.ts";
import type { Mark } from "./watch.ts";
export type Lang = "en" | "hi" | "kn";
export const Locale = React.createContext<Lang>("en");
export function useT() {
  const l = useContext(Locale);
  return (a: string, b: string, c: string) =>
    l === "hi" ? b : l === "kn" ? c : a;
}
export const runtime = document
  .querySelector('meta[name="st-runtime"]')
  ?.getAttribute("content");
export const local = runtime === "desktop";
export const portable =
  location.protocol === "file:" || runtime === "offline" || isAndroid();
export const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export async function api(
  path: string,
  query?: string | object,
  stop?: AbortSignal,
  timeout?: number,
) {
  const token =
    document.querySelector('meta[name="st-token"]')?.getAttribute("content") ||
    "";
  const res = await fetch(path, {
    method: query ? "POST" : "GET",
    headers: {
      "X-SourceTrail": token,
      ...(query ? { "Content-Type": "application/json" } : {}),
    },
    body: query
      ? JSON.stringify(typeof query === "string" ? { query } : query)
      : undefined,
    redirect: "error",
    signal: stop
      ? AbortSignal.any([stop, AbortSignal.timeout(query ? 12000 : 16000)])
      : AbortSignal.timeout(timeout ?? (query ? 35000 : 29000)),
  });
  if (!res.ok) throw Error("Unavailable");
  return res.json();
}
export function download(
  name: string,
  content: any,
  format = "application/json",
) {
  if (isAndroid())
    return saveBytes(
      name,
      new TextEncoder().encode(
        typeof content === "string"
          ? content
          : JSON.stringify(content, null, 2),
      ),
      format,
    );
  const link = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob(
      [
        typeof content === "string"
          ? content
          : JSON.stringify(content, null, 2),
      ],
      { type: format },
    ),
  );
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export const Announcement = React.createContext("");
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    t = useT(),
    message = useContext(Announcement);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => {
      d.close();
      window.speechSynthesis?.cancel();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="inside">
        <div className="split modalhead">
          <h2>{title}</h2>
          <button
            className="icon"
            onClick={close}
            aria-label={t("Close", "बंद करें", "ಮುಚ್ಚಿ")}
          >
            <X />
          </button>
        </div>
        {message && (
          <div className="modal-notice" role="status">
            {message}
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
export function useLabels() {
  const t = useT();
  return {
    ...Object.fromEntries(Object.keys(bounded).map((x) => [x, x])),
    degree: t("Degree", "डिग्री", "ಪದವಿ"),
    year: t("Current year", "वर्तमान वर्ष", "ಪ್ರಸ್ತುತ ವರ್ಷ"),
    semester: t(
      "Semesters attempted",
      "सेमेस्टर परीक्षा दी",
      "ಪರೀಕ್ಷೆ ಬರೆದ ಸೆಮಿಸ್ಟರ್‌ಗಳು",
    ),
    completed: t("Semesters completed", "पूर्ण सेमेस्टर", "ಪೂರ್ಣಗೊಂಡ ಸೆಮಿಸ್ಟರ್‌ಗಳು"),
    grade: t("CGPA / 10", "सीजीपीए / 10", "ಸಿಜಿಪಿಎ / 10"),
    percent: t("Aggregate %", "कुल अंक %", "ಒಟ್ಟು ಅಂಕ %"),
    school: t("Class XII %", "कक्षा 12 %", "12ನೇ ತರಗತಿ %"),
    adult: t("18+ at registration", "पंजीकरण पर 18+", "ನೋಂದಣಿಗೆ 18+"),
    citizen: t("Indian citizen", "भारतीय नागरिक", "ಭಾರತೀಯ ಪ್ರಜೆ"),
    interests: t("Interests or skills", "कौशल या रुचि", "ಆಸಕ್ತಿ ಅಥವಾ ಕೌಶಲ"),
    city: t("Preferred city", "पसंदीदा शहर", "ಆದ್ಯತೆಯ ನಗರ"),
    yes: t("Yes", "हाँ", "ಹೌದು"),
    no: t("No", "नहीं", "ಇಲ್ಲ"),
    School: t("School", "स्कूल", "ಶಾಲೆ"),
    matches: t("Listed checks pass", "दिए गए नियम पूरे", "ತೋರಿಸಿದ ಷರತ್ತುಗಳು ಪೂರೈಕೆ"),
    outside: t("A condition is unmet", "शर्त पूरी नहीं", "ಒಂದು ಷರತ್ತು ಬಾಕಿ"),
    review: t("Conflicting guidance", "विरोधी निर्देश", "ವಿಭಿನ್ನ ಸೂಚನೆಗಳು"),
    past: t("Past deadline", "समय समाप्त", "ಅವಧಿ ಮುಗಿದಿದೆ"),
    unknown: t("Check details", "विवरण देखें", "ವಿವರ ಪರಿಶೀಲಿಸಿ"),
    pass: t("Met", "पूरी", "ಪೂರೈಕೆ"),
    fail: t("Unmet", "अधूरी", "ಬಾಕಿ"),
    Internship: t("Internship", "इंटर्नशिप", "ಇಂಟರ್ನ್‌ಶಿಪ್"),
    Scholarship: t("Scholarship", "छात्रवृत्ति", "ವಿದ್ಯಾರ್ಥಿವೇತನ"),
    "Early career": t("Early career", "करियर की शुरुआत", "ವೃತ್ತಿ ಆರಂಭ"),
    Program: t("Program", "कार्यक्रम", "ಕಾರ್ಯಕ್ರಮ"),
    "Application deadline": t("Student submission", "आवेदन जमा", "ಅರ್ಜಿ ಸಲ್ಲಿಕೆ"),
    "Institute verification": t(
      "Institute verification",
      "संस्थान सत्यापन",
      "ಸಂಸ್ಥೆ ಪರಿಶೀಲನೆ",
    ),
    "District verification": t(
      "District verification",
      "जिला सत्यापन",
      "ಜಿಲ್ಲಾ ಪರಿಶೀಲನೆ",
    ),
    Saved: t("Saved", "सहेजा", "ಉಳಿಸಿದೆ"),
    Preparing: t("Preparing", "तैयारी", "ಸಿದ್ಧತೆ"),
    Applied: t("Applied", "आवेदन किया", "ಅರ್ಜಿ ಸಲ್ಲಿಸಿದೆ"),
    Interview: t("Interview", "साक्षात्कार", "ಸಂದರ್ಶನ"),
    Closed: t("Closed", "बंद", "ಮುಚ್ಚಲಾಗಿದೆ"),
    Unpaid: t("Unpaid", "बिना वेतन", "ವೇತನ ಇಲ್ಲ"),
    Stipend: t("Stipend", "वजीफा", "ಭತ್ಯೆ"),
  } as Record<string, string>;
}
export function useSummary(r: Entry) {
  const t = useT();
  const s: Record<string, [string, string]> = {
    isro: [
      "विज्ञान एवं तकनीक के छात्रों के लिए। न्यूनतम 60% या 6.32 सीजीपीए। केंद्र से तारीख जाँचें।",
      "ವಿಜ್ಞಾನ ಮತ್ತು ತಂತ್ರಜ್ಞಾನ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ. ಕನಿಷ್ಠ 60% ಅಥವಾ 6.32 ಸಿಜಿಪಿಎ. ಕೇಂದ್ರದಲ್ಲಿ ದಿನಾಂಕ ಪರಿಶೀಲಿಸಿ.",
    ],
    explore: [
      "भारत और सामान्य पेज की वर्ष शर्तें अलग हैं। पद की सूचना देखें।",
      "ಭಾರತ ಮತ್ತು ಸಾಮಾನ್ಯ ಪುಟದ ವರ್ಷದ ನಿಯಮ ಬೇರೆ. ಹುದ್ದೆಯ ಸೂಚನೆ ಪರಿಶೀಲಿಸಿ.",
    ],
    gsoc: [
      "छात्रों या ओपन सोर्स के नए सहयोगियों के लिए ऑनलाइन कार्यक्रम। काम की पात्रता देखें।",
      "ವಿದ್ಯಾರ್ಥಿ ಅಥವಾ ಓಪನ್ ಸೋರ್ಸ್ ಆರಂಭಿಕರಿಗೆ ಆನ್‌ಲೈನ್ ಕಾರ್ಯಕ್ರಮ. ಕೆಲಸದ ಅರ್ಹತೆ ಪರಿಶೀಲಿಸಿ.",
    ],
    reliance: [
      "प्रथम वर्ष के नियमित स्नातक छात्र। आय, कोर्स और तिथि की शर्तें जाँचें।",
      "ಮೊದಲ ವರ್ಷದ ಪೂರ್ಣಕಾಲಿಕ ಪದವಿ. ಆದಾಯ, ಕೋರ್ಸ್ ಮತ್ತು ದಿನಾಂಕ ಪರಿಶೀಲಿಸಿ.",
    ],
    adobe: [
      "मास्टर्स या पीएचडी के लिए शोध इंटर्नशिप। पद और स्थान जाँचें।",
      "ಸ್ನಾತಕೋತ್ತರ ಅಥವಾ ಪಿಎಚ್‌ಡಿ ಸಂಶೋಧನಾ ಇಂಟರ್ನ್‌ಶಿಪ್. ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ.",
    ],
    niti: [
      "स्नातक मार्ग। चौथे सेमेस्टर की परीक्षा और कक्षा 12 के अंक जाँचें।",
      "ಪದವಿ ಮಾರ್ಗ. ನಾಲ್ಕನೇ ಸೆಮಿಸ್ಟರ್ ಪರೀಕ್ಷೆ ಮತ್ತು 12ನೇ ತರಗತಿ ಅಂಕ ಪರಿಶೀಲಿಸಿ.",
    ],
    spectrum: [
      "स्नातक के तीसरे वर्ष में सिग्नल प्रोसेसिंग शोध का अवसर।",
      "ಮೂರನೇ ವರ್ಷದ ಪದವಿ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಸಿಗ್ನಲ್ ಪ್ರೊಸೆಸಿಂಗ್ ಸಂಶೋಧನೆ.",
    ],
    pmusp: [
      "बोर्ड का पर्सेंटाइल, आय और दूसरी सहायता के नियम जाँचें।",
      "ಬೋರ್ಡ್ ಪರ್ಸೆಂಟೈಲ್, ಆದಾಯ ಹಾಗೂ ಇತರ ನೆರವಿನ ಷರತ್ತು ನೋಡಿ.",
    ],
    "isro-project": [
      "इंजीनियरिंग के छह सेमेस्टर पूरे होने चाहिए। केंद्र की उपलब्धता जाँचें।",
      "ಎಂಜಿನಿಯರಿಂಗ್ ಆರು ಸೆಮಿಸ್ಟರ್ ಪೂರ್ಣಗೊಳಿಸಬೇಕು. ಕೇಂದ್ರದ ಲಭ್ಯತೆ ಪರಿಶೀಲಿಸಿ.",
    ],
    "reliance-pg": [
      "चुनिंदा स्नातकोत्तर पाठ्यक्रम। गेट और स्नातक अंक की अलग शर्तें जाँचें।",
      "ಆಯ್ದ ಸ್ನಾತಕೋತ್ತರ ಕೋರ್ಸ್‌ಗಳಿಗೆ. ಗೇಟ್ ಮತ್ತು ಪದವಿ ಅಂಕಗಳ ಷರತ್ತು ಪರಿಶೀಲಿಸಿ.",
    ],
    nmmss: [
      "स्कूली छात्रों के लिए। आवेदन और दोनों सत्यापन की तारीखें अलग हैं।",
      "ಶಾಲಾ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ. ಅರ್ಜಿ ಮತ್ತು ಎರಡೂ ಪರಿಶೀಲನೆಗಳ ದಿನಾಂಕಗಳು ಬೇರೆ.",
    ],
    aicte: [
      "आधिकारिक निर्देशिका में अपनी शाखा खोजें। तारीख और राशि हर पद की अलग है।",
      "ಅಧಿಕೃತ ಪಟ್ಟಿಯಲ್ಲಿ ನಿಮ್ಮ ವಿಭಾಗ ಹುಡುಕಿ. ಪ್ರತಿ ಹುದ್ದೆಯ ಅವಧಿ ಮತ್ತು ಭತ್ಯೆ ಬೇರೆ.",
    ],
    ncs: [
      "एनसीएस अपनी सेवाओं के लिए शुल्क नहीं लेता। भुगतान की माँग सीधे जाँचें।",
      "ಎನ್‌ಸಿಎಸ್ ತನ್ನ ಸೇವೆಗಳಿಗೆ ಶುಲ್ಕ ಪಡೆಯುವುದಿಲ್ಲ. ಹಣದ ಬೇಡಿಕೆಯನ್ನು ನೇರವಾಗಿ ಪರಿಶೀಲಿಸಿ.",
    ],
  };
  return r.board
    ? t(
        "Read the employer posting for availability, pay, closing date and work location.",
        "उपलब्धता, वेतन, स्थान और अंतिम तारीख के लिए मूल विज्ञापन पढ़ें।",
        "ಲಭ್ಯತೆ, ವೇತನ, ಸ್ಥಳ ಮತ್ತು ಕೊನೆಯ ದಿನಾಂಕಕ್ಕಾಗಿ ಮೂಲ ಪ್ರಕಟಣೆ ಓದಿ.",
      )
    : t(r.summary, ...(s[r.id] || [r.summary, r.summary]));
}
export function Badge({ r }: { r: Entry }) {
  const logo =
    r.org === "Microsoft"
      ? "ms"
      : r.org === "Google"
        ? "gg"
        : r.org === "ISRO"
          ? "space"
          : r.org === "Adobe Research"
            ? "adobe"
            : "";
  return (
    <span className={"logo " + logo} aria-hidden>
      {logo === "ms" ? (
        <i />
      ) : logo === "space" ? (
        <svg viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="12" stroke="#70c3ff" fill="none" />
          <ellipse
            cx="18"
            cy="18"
            rx="17"
            ry="5"
            fill="none"
            transform="rotate(-33 18 18)"
            stroke="#fca053"
            strokeWidth="2"
          />
          <path d="M13 29L22 6L22 20Z" fill="#fff" />
        </svg>
      ) : logo === "gg" ? (
        "G"
      ) : (
        r.org
          .split(" ")
          .slice(0, 2)
          .map((w) => w[0])
          .join("")
      )}
    </span>
  );
}
export function Source({ r }: { r: Entry }) {
  const t = useT();
  return (
    <>
      <a
        className="source"
        href={r.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        <ExternalLink />
        {new URL(r.url).hostname}
      </a>
      <blockquote>{r.evidence}</blockquote>
      {r.other && (
        <>
          <a
            className="source"
            href={r.other}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink />
            {t("Second source", "दूसरा स्रोत", "ಎರಡನೆಯ ಮೂಲ")}
          </a>
          <blockquote>{r.second}</blockquote>
        </>
      )}
    </>
  );
}
export function ProfileForm({
  profile,
  save,
  clear,
}: {
  profile: Profile;
  save: (p: Profile) => void;
  clear: () => void;
}) {
  const [p, set] = useState(profile),
    [grade, setGrade] = useState(""),
    labels = useLabels(),
    t = useT();
  const changes = simulate(guides, p, grade, today());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid(p)) save(p);
      }}
    >
      <p>
        {t(
          "All fields are optional. Saved only in this browser. Use completed scores, never identification numbers.",
          "सभी फ़ील्ड वैकल्पिक हैं। डेटा इस ब्राउज़र में रहेगा।",
          "ಎಲ್ಲ ವಿವರಗಳು ಐಚ್ಛಿಕ. ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ ಉಳಿಯುತ್ತದೆ.",
        )}
      </p>
      <div className="grid2">
        {(
          [
            "degree",
            "year",
            "grade",
            "percent",
            "school",
            "semester",
            "completed",
            "adult",
            "citizen",
            "city",
            "interests",
          ] as (keyof Profile)[]
        ).map((k) => {
          const opts =
            k === "degree"
              ? ["School", "UG", "PG", "PhD"]
              : ["adult", "citizen"].includes(k)
                ? ["yes", "no"]
                : null;
          const prop = {
            value: p[k] || "",
            onChange: (
              e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
            ) => set({ ...p, [k]: e.target.value }),
          };
          return (
            <label key={k}>
              {labels[k]}
              {opts ? (
                <select {...prop}>
                  <option value="">—</option>
                  {opts.map((v) => (
                    <option key={v} value={v}>
                      {labels[v] || v}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  {...prop}
                  maxLength={160}
                  placeholder={
                    k === "interests"
                      ? "AI, research, data"
                      : k === "city"
                        ? "Bengaluru"
                        : ""
                  }
                  inputMode={bounded[k] ? "decimal" : "text"}
                />
              )}
            </label>
          );
        })}
      </div>
      {!valid(p) && (
        <p role="alert" className="warn">
          {t(
            "Check score ranges and semester counts.",
            "अंक और सेमेस्टर जाँचें।",
            "ಅಂಕ ಮತ್ತು ಸೆಮಿಸ್ಟರ್ ಪರಿಶೀಲಿಸಿ.",
          )}
        </p>
      )}
      <div className="well">
        <label>
          {t(
            "What if my CGPA changes?",
            "अगर मेरा सीजीपीए बदले?",
            "ನನ್ನ ಸಿಜಿಪಿಎ ಬದಲಾದರೆ?",
          )}
          <input
            inputMode="decimal"
            placeholder="0 – 10"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
          />
        </label>
        {grade &&
          (!valid({ ...p, grade }) ? (
            <p className="warn">0 – 10</p>
          ) : changes.length ? (
            changes.map((x) => (
              <p key={x.e.id}>
                {x.e.title} · {labels[x.before]} → <b>{labels[x.after]}</b>
              </p>
            ))
          ) : (
            <p>
              {t(
                "No change in listed criteria. Only rules with an explicit CGPA are simulated.",
                "दिए गए सीजीपीए नियमों में कोई बदलाव नहीं।",
                "ಪಟ್ಟಿಯ ಸಿಜಿಪಿಎ ಷರತ್ತುಗಳಲ್ಲಿ ಬದಲಾವಣೆ ಇಲ್ಲ.",
              )}
            </p>
          ))}
      </div>
      <div className="actions">
        <button className="primary" disabled={!valid(p)}>
          {t("Save profile", "प्रोफ़ाइल सहेजें", "ಪ್ರೊಫೈಲ್ ಉಳಿಸಿ")}
        </button>
        <button
          className="quiet"
          type="button"
          onClick={() => {
            save({});
          }}
        >
          {t("Reset profile", "प्रोफ़ाइल हटाएँ", "ಪ್ರೊಫೈಲ್ ಅಳಿಸಿ")}
        </button>
      </div>
      <button className="text danger" type="button" onClick={clear}>
        <Trash2 />
        {t(
          "Delete all local app data",
          "स्थानीय डेटा हटाएँ",
          "ಎಲ್ಲ ಸ್ಥಳೀಯ ಮಾಹಿತಿ ಅಳಿಸಿ",
        )}
      </button>
    </form>
  );
}
export function Card({
  r,
  profile,
  mark,
  selected,
  toggle,
  compare,
  open,
  absent,
}: {
  r: Entry;
  profile: Profile;
  mark?: Mark;
  selected: boolean;
  toggle: () => void;
  compare: () => void;
  open: () => void;
  absent: boolean;
}) {
  const t = useT(),
    l = useLabels(),
    m = check(r, profile, today());
  return (
    <article className={"card" + (selected ? " chosen" : "")}>
      <div className="row">
        <Badge r={r} />
        <div className="identity">
          <strong>{r.org}</strong>
          <span>{l[r.kind]}</span>
        </div>
        <button
          className={"icon push" + (mark ? " gold" : "")}
          aria-label={t("Save ", "सहेजें ", "ಉಳಿಸಿ ") + r.title}
          aria-pressed={!!mark}
          onClick={toggle}
        >
          {mark ? <BookmarkCheck /> : <Bookmark />}
        </button>
      </div>
      <h3>
        <button onClick={open}>{r.title}</button>
      </h3>
      <div className="meta">
        <span>
          <MapPin />
          {r.place}
        </span>
        {r.period && (
          <span>
            <Clock3 />
            {r.period}
          </span>
        )}
        {r.pay && <span>{l[r.pay] || r.pay}</span>}
      </div>
      <div className="cardFoot split">
        <button
          className={
            "sourcehint " +
            (absent || ["past", "review", "outside"].includes(m.status)
              ? "warn"
              : "")
          }
          onClick={open}
        >
          {absent || m.status === "review" ? (
            <TriangleAlert />
          ) : (
            <ShieldCheck />
          )}
          {absent
            ? t("Missing from feed", "फ़ीड में नहीं", "ಪಟ್ಟಿಯಿಂದ ಕಾಣೆಯಾಗಿದೆ")
            : mark
              ? l[mark.stage]
              : m.status !== "unknown"
                ? l[m.status]
                : r.board
                  ? t("Board listing", "बोर्ड सूची", "ಹುದ್ದೆ ಪಟ್ಟಿ")
                  : t("Source guide", "स्रोत गाइड", "ಮೂಲ ಮಾಹಿತಿ")}
        </button>
        <label className="choice">
          <input type="checkbox" checked={selected} onChange={compare} />
          {t("Compare", "तुलना", "ಹೋಲಿಕೆ")}
        </label>
      </div>
    </article>
  );
}
export const stages = ["Saved", "Preparing", "Applied", "Interview", "Closed"];
export function Detail({
  r,
  profile,
  mark,
  toggle,
  record,
  checked,
  absent,
  alert,
}: {
  r: Entry;
  profile: Profile;
  mark?: Mark;
  toggle: () => void;
  record: (x: Mark) => void;
  checked: string;
  absent: boolean;
  alert: (x: string) => void;
}) {
  const t = useT(),
    lang = useContext(Locale),
    l = useLabels(),
    summary = useSummary(r),
    state = check(r, profile, today()),
    history = schedule(r, today());
  const say = () => {
    if (!window.speechSynthesis) {
      alert(t("Voice unavailable", "आवाज़ उपलब्ध नहीं", "ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ"));
      return;
    }
    if (speechSynthesis.speaking) {
      speechSynthesis.cancel();
      return;
    }
    const msg = new SpeechSynthesisUtterance(r.title + ". " + summary);
    msg.lang = lang + "-IN";
    msg.onerror = () =>
      alert(
        t(
          "Select a supported device voice",
          "उपलब्ध आवाज़ चुनें",
          "ಲಭ್ಯವಿರುವ ಧ್ವನಿ ಆಯ್ಕೆಮಾಡಿ",
        ),
      );
    speechSynthesis.speak(msg);
  };
  const tasks = r.steps.length
    ? r.steps
    : [
        t(
          "Check the actual vacancy and work location",
          "पद और स्थान जाँचें",
          "ಹುದ್ದೆ ಮತ್ತು ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ",
        ),
        t(
          "Check eligibility and closing date",
          "पात्रता और तारीख जाँचें",
          "ಅರ್ಹತೆ ಮತ್ತು ದಿನಾಂಕ ನೋಡಿ",
        ),
        t(
          "Prepare a résumé and supporting documents",
          "रिज्यूमे और दस्तावेज़ तैयार करें",
          "ರೆಸ್ಯೂಮೆ ಮತ್ತು ದಾಖಲೆ ಸಿದ್ಧಪಡಿಸಿ",
        ),
      ];
  return (
    <>
      <div className="row">
        <Badge r={r} />
        <strong>{r.org}</strong>
        <span className="muted">{l[r.kind]}</span>
        <button
          className="icon push"
          aria-label={t("Read aloud", "सुनें", "ಕೇಳಿ")}
          onClick={say}
        >
          <Volume2 />
        </button>
      </div>
      <p>{summary}</p>
      {absent && (
        <p className="warn">
          {t(
            "Missing from the last successful board check. Confirm directly.",
            "पिछली जाँच में पद नहीं मिला।",
            "ಕೊನೆಯ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಹುದ್ದೆ ಸಿಗಲಿಲ್ಲ.",
          )}
        </p>
      )}
      <div className="meta">
        <span>
          <MapPin />
          {r.place}
        </span>
        {r.period && <span>{r.period}</span>}
        {r.pay && <span>{l[r.pay] || r.pay}</span>}
      </div>
      <div className="actions">
        <a
          className="primary"
          href={r.url}
          target="_blank"
          rel="noreferrer noopener"
        >
          {t("Open source", "स्रोत देखें", "ಮೂಲ ತೆರೆಯಿರಿ")}
          <ExternalLink />
        </a>
        <button className="secondary" onClick={toggle}>
          {mark ? <BookmarkCheck /> : <Bookmark />}
          {mark
            ? t("Remove", "हटाएँ", "ತೆಗೆದುಹಾಕಿ")
            : t("Save & track", "सहेजें", "ಉಳಿಸಿ")}
        </button>
      </div>
      <section className="well">
        <h3 className={state.status === "matches" ? "mint" : "warn"}>
          {l[state.status]}
        </h3>
        {state.rules.map((x) => (
          <div className="split rule" key={x.rule}>
            <span>
              {x.rule
                .split("|")
                .map((a) => {
                  const [f, v] = a.split(":");
                  return (
                    l[f] +
                    " " +
                    (bounded[f] && !v.startsWith("=") ? "≥ " : "") +
                    (l[v] || v)
                  );
                })
                .join(t(" or ", " या ", " ಅಥವಾ "))}
            </span>
            <b>{l[x.result]}</b>
          </div>
        ))}
        <small>
          {t(
            "Only the conditions shown are checked. Verify the full notice before applying.",
            "दिखाई गई शर्तें ही जाँची गई हैं। मूल सूचना पढ़ें।",
            "ಇಲ್ಲಿ ತೋರಿಸಿದ ಷರತ್ತುಗಳನ್ನು ಮಾತ್ರ ಪರಿಶೀಲಿಸಲಾಗಿದೆ. ಮೂಲ ಸೂಚನೆ ಓದಿ.",
          )}
        </small>
      </section>
      {history.length > 0 && (
        <section>
          <h3>{t("Revised deadlines", "संशोधित तिथियाँ", "ಪರಿಷ್ಕೃತ ದಿನಾಂಕಗಳು")}</h3>
          {history.map((x) => (
            <div className="rule split" key={x.field}>
              <span>{l[x.field]}</span>
              <span>
                <s>{x.was}</s> {x.date}
              </span>
            </div>
          ))}
        </section>
      )}
      {mark && (
        <div className="well">
          <div className="grid2">
            <label>
              {t("Progress", "प्रगति", "ಪ್ರಗತಿ")}
              <select
                value={mark.stage}
                onChange={(e) => record({ ...mark, stage: e.target.value })}
              >
                {stages.map((x) => (
                  <option key={x} value={x}>
                    {l[x]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("My reminder date", "मेरी तारीख", "ನನ್ನ ಜ್ಞಾಪನೆ")}
              <input
                type="date"
                value={mark.due}
                onChange={(e) => record({ ...mark, due: e.target.value })}
              />
            </label>
          </div>
          {mark.due && (
            <button
              className="text"
              onClick={() =>
                download(
                  "SourceTrail.ics",
                  calendar(r.title, mark.due, r.id),
                  "text/calendar",
                )
              }
            >
              <CalendarPlus />
              {t("Export calendar reminder", "कैलेंडर डाउनलोड", "ಕ್ಯಾಲೆಂಡರ್ ಡೌನ್‌ಲೋಡ್")}
            </button>
          )}
        </div>
      )}
      <h3>{t("Application checklist", "आवेदन सूची", "ಅರ್ಜಿ ಪಟ್ಟಿ")}</h3>
      {tasks.map((x, i) => (
        <label className="task" key={x}>
          <input
            type="checkbox"
            checked={!!mark?.done.includes(String(i))}
            onChange={(e) =>
              record({
                row: r,
                stage: "Preparing",
                due: "",
                ...mark,
                done: e.target.checked
                  ? [...(mark?.done || []), String(i)]
                  : (mark?.done || []).filter((x) => x !== String(i)),
              })
            }
          />
          {x}
        </label>
      ))}
      <section className="well">
        <h3>{t("Evidence", "प्रमाण", "ಆಧಾರ")}</h3>
        <small>
          {t("Index date", "सूची दिनांक", "ಸೂಚಿ ದಿನಾಂಕ")} · {checked || collected}
          {r.updated
            ? " · " +
              t("Employer edit", "अद्यतन", "ನವೀಕರಣ") +
              " " +
              r.updated.slice(0, 10)
            : ""}
        </small>
        <Source r={r} />
      </section>
      <div className="actions">
        <button
          className="secondary"
          onClick={() =>
            download("SourceTrail-source.json", {
              entry: r,
              indexDate: checked || collected,
              stageHistory: history,
            })
          }
        >
          <Download />
          JSON
        </button>
        <button className="secondary" onClick={() => window.print()}>
          <Printer />
          PDF
        </button>
      </div>
    </>
  );
}
