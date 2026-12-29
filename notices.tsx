import { useState, useRef, useEffect } from "react";
import {
  Download,
  FileUp,
  Printer,
  Search,
  TriangleAlert,
  Plus,
  Trash2,
} from "lucide-react";
import { analyze, duplicates, type Notice } from "./review.ts";
import { guides } from "./catalog.ts";
import { download, useLabels, useT } from "./ui.tsx";
declare const PDF_SCRIPT: string;
declare const PDF_ENGINE: string;
let lib: typeof import("pdfjs-dist") | undefined;
let pending: Promise<typeof import("pdfjs-dist")> | undefined;
const blob = (data: string) =>
  URL.createObjectURL(new Blob([data], { type: "text/javascript" }));
async function readFile(file: File) {
  if (file.size > 8 * 1024 * 1024 || !file.size) throw Error();
  const data = new Uint8Array(await file.arrayBuffer());
  if (/\.(txt|md)$/i.test(file.name)) {
    const text = new TextDecoder("utf8", { fatal: true }).decode(data);
    if (!text.trim() || text.includes("\0") || text.length > 64000)
      throw Error();
    return text;
  }
  if (
    !/\.pdf$/i.test(file.name) ||
    new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-"
  )
    throw Error();
  if (!lib) {
    pending ??= import(blob(PDF_SCRIPT));
    lib = await pending!;
    lib.GlobalWorkerOptions.workerSrc = blob(PDF_ENGINE);
  }
  const task = lib.getDocument({
    data,
    isEvalSupported: false,
    useWasm: false,
    disableFontFace: true,
    stopAtErrors: true,
  });
  const timeout = setTimeout(() => void task.destroy(), 18000);
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 20) throw Error();
    let text = "";
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n),
        items = await page.getTextContent();
      const body = items.items
        .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : ""))
        .join("")
        .trim();
      if (!body) throw Error();
      text += "[Page " + n + "]\n" + body + "\n";
      if (text.length > 64000) throw Error();
    }
    return text;
  } finally {
    clearTimeout(timeout);
    await task.destroy();
  }
}
const blank = () => ({ body: "", name: "" });
export function Notices() {
  const [docs, set] = useState<Notice[]>([blank(), blank()]),
    [out, show] = useState<ReturnType<typeof analyze>>(),
    t = useT(),
    labels = useLabels();
  const [error, fail] = useState(""),
    [loading, busy] = useState(false),
    [invalid, block] = useState<number[]>([]);
  const anchor = useRef<HTMLDivElement>(null),
    seq = useRef(0);
  const sample = guides.find((x) => x.id === "nmmss")!;
  const [example, exampleSet] = useState(false);
  const risks: Record<string, string> = {
    secret: t(
      "Password or OTP request",
      "OTP या पासवर्ड माँगा",
      "OTP ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ಬೇಡಿಕೆ",
    ),
    money: t("Payment language", "भुगतान की बात", "ಪಾವತಿಯ ಉಲ್ಲೇಖ"),
    pressure: t(
      "Pressure or guaranteed selection",
      "दबाव या गारंटी",
      "ಒತ್ತಡ ಅಥವಾ ಖಾತರಿ",
    ),
    short: t("Shortened link", "छोटा लिंक", "ಸಂಕ್ಷಿಪ್ತ ಲಿಂಕ್"),
    instructions: t("Embedded instructions", "छिपे निर्देश", "ಸೇರಿಸಿದ ನಿರ್ದೇಶನಗಳು"),
  };
  function update(next: Notice[], i = -1) {
    seq.current++;
    busy(false);
    set(next);
    show(undefined);
    fail("");
    exampleSet(false);
    block(i < 0 ? [] : invalid.filter((x) => x !== i));
  }
  function run(next: Notice[]) {
    show(undefined);
    fail("");
    try {
      show(
        analyze(
          next
            .map((n, i) => ({ ...n, name: n.name || "#" + (i + 1) }))
            .filter((n) => n.body.trim()),
        ),
      );
      requestAnimationFrame(() =>
        anchor.current?.scrollIntoView({ block: "start" }),
      );
    } catch {
      fail(
        t(
          "Enter at least one notice. Limit each to 64,000 characters.",
          "एक सूचना लिखें। सीमा 64,000 वर्ण।",
          "ಒಂದು ಸೂಚನೆ ಸೇರಿಸಿ. ಪ್ರತಿ ಸೂಚನೆಗೆ 64,000 ಅಕ್ಷರ ಮಿತಿ.",
        ),
      );
    }
  }
  async function upload(f: File, i: number) {
    const n = ++seq.current;
    busy(true);
    fail("");
    show(undefined);
    try {
      const body = await readFile(f);
      if (seq.current === n)
        update(
          docs.map((d, j) => (j === i ? { body, name: f.name } : d)),
          i,
        );
    } catch {
      if (n === seq.current) {
        fail(
          t(
            "Import failed. Use a text PDF with no blank pages (up to 20 pages), UTF-8 TXT or MD. Edit or replace the marked input.",
            "फ़ाइल नहीं खुली। चिह्नित पाठ बदलें।",
            "ಫೈಲ್ ಓದಲಾಗಲಿಲ್ಲ. ಗುರುತಿಸಿದ ಪಠ್ಯ ಬದಲಿಸಿ.",
          ),
        );
        block([...invalid, i]);
      }
    } finally {
      if (seq.current === n) busy(false);
    }
  }
  useEffect(
    () => () => {
      seq.current++;
    },
    [],
  );
  const active = docs
    .map((n, i) => ({ ...n, name: n.name || "#" + (i + 1) }))
    .filter((d) => d.body.trim());
  const pairs = out ? duplicates(active) : [];
  return (
    <div className="wrap lower">
      <div className="split wraprow">
        <div>
          <h1>{t("Check notices", "सूचना जाँचें", "ಸೂಚನೆ ಪರಿಶೀಲಿಸಿ")}</h1>
          <p>
            {t(
              "Compare dates, fees and CGPA. Review suspicious requests. Text stays in this tab.",
              "तिथियाँ, शुल्क और सीजीपीए की तुलना करें। पाठ इसी टैब में रहता है।",
              "ದಿನಾಂಕ, ಶುಲ್ಕ, ಸಿಜಿಪಿಎ ಹೋಲಿಸಿ. ಪಠ್ಯ ಇದೇ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ಇರುತ್ತದೆ.",
            )}
          </p>
        </div>
        <button
          className="secondary"
          onClick={() => {
            if (
              active.length &&
              !confirm(t("Replace all notices?", "सभी बदलें?", "ಎಲ್ಲ ಬದಲಿಸಬೇಕೇ?"))
            )
              return;
            const next = [
              {
                name: "PIB · 01 Oct 2026",
                link: sample.other,
                body: "Application deadline: 31 October 2026\nInstitute verification: 15 November 2026\nDistrict verification: 30 November 2026",
              },
              {
                name: "PIB · 31 Oct 2026",
                link: sample.url,
                body: "Application deadline: 15 November 2026\nInstitute verification: 30 November 2026\nDistrict verification: 15 December 2026",
              },
            ];
            update(next);
            exampleSet(true);
            run(next);
          }}
        >
          {t("Try revised scholarship dates", "उदाहरण देखें", "ಉದಾಹರಣೆ ನೋಡಿ")}
        </button>
      </div>
      <div className="grid2">
        {docs.map((d, i) => (
          <section
            className={"well editor" + (invalid.includes(i) ? " invalid" : "")}
            key={i}
          >
            <div className="split">
              <label htmlFor={"doc" + i}>
                {t("Notice", "सूचना", "ಸೂಚನೆ")} {i + 1}
              </label>
              <label className="upload">
                <FileUp />
                {t("Open file", "फ़ाइल खोलें", "ಫೈಲ್ ತೆರೆಯಿರಿ")}
                <input
                  type="file"
                  disabled={loading}
                  accept=".pdf,.txt,.md"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void upload(f, i);
                  }}
                />
              </label>
            </div>
            <textarea
              id={"doc" + i}
              spellCheck={false}
              value={d.body}
              disabled={loading}
              maxLength={64001}
              placeholder={t(
                "Paste an English notice or message…",
                "अंग्रेज़ी सूचना डालें…",
                "ಇಂಗ್ಲಿಷ್ ಸೂಚನೆ ಅಂಟಿಸಿ…",
              )}
              onChange={(e) =>
                update(
                  docs.map((v, j) =>
                    i === j ? { body: e.target.value, name: "" } : v,
                  ),
                  i,
                )
              }
            />
            <div className="split">
              <small>
                {invalid.includes(i) ? "⚠ " : ""}
                {d.name || d.body.length + " / 64,000"}
              </small>
              <button
                className="icon"
                disabled={loading}
                aria-label={"Clear " + (i + 1)}
                onClick={() =>
                  update(
                    docs.map((v, j) => (i === j ? blank() : v)),
                    i,
                  )
                }
              >
                <Trash2 />
              </button>
            </div>
          </section>
        ))}
      </div>
      <small>
        {t(
          "English rules · 8 MiB per file · 20 text PDF pages · No scan OCR. Omit personal IDs and secrets.",
          "अंग्रेज़ी पाठ · 8 MiB · अधिकतम 20 PDF पृष्ठ। निजी जानकारी न डालें।",
          "ಇಂಗ್ಲಿಷ್ ಪಠ್ಯ · 8 MiB · 20 PDF ಪುಟ. ಖಾಸಗಿ ಮಾಹಿತಿಯನ್ನು ಹಾಕಬೇಡಿ.",
        )}
      </small>
      {error && (
        <p role="alert" className="warn">
          {error}
        </p>
      )}
      <div className="actions">
        <button
          className="primary"
          disabled={!!invalid.length || loading}
          onClick={() => run(docs)}
        >
          <Search />
          {loading ? "…" : t("Analyze notices", "जाँचें", "ಪರಿಶೀಲಿಸಿ")}
        </button>
        {docs.length < 4 && (
          <button
            className="secondary"
            disabled={!!invalid.length || loading}
            onClick={() => update([...docs, blank()])}
          >
            <Plus />
            {t("Add notice", "जोड़ें", "ಸೇರಿಸಿ")}
          </button>
        )}
        <button className="quiet" onClick={() => update([blank(), blank()])}>
          {t("Clear all", "सभी हटाएँ", "ಎಲ್ಲ ಅಳಿಸಿ")}
        </button>
      </div>
      {out && (
        <div className="paper" ref={anchor}>
          <div className="split wraprow">
            <h2>{t("Review findings", "जाँच परिणाम", "ಪರಿಶೀಲನೆ")}</h2>
            <div className="row">
              <button
                className="secondary"
                onClick={() =>
                  download("SourceTrail-review.json", {
                    sources: active.map(({ name, link }) => ({ name, link })),
                    ...out,
                    possibleCopies: pairs,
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
          </div>
          <p>
            {t(
              "Review cues only. A match does not establish authenticity. Check dates, audiences and conditions at the source. Exports include excerpts.",
              "मिलान प्रामाणिकता का प्रमाण नहीं है। स्रोत जाँचें।",
              "ಹೋಲಿಕೆಯು ನೈಜತೆಗೆ ಪುರಾವೆಯಲ್ಲ. ಮೂಲ ಪರಿಶೀಲಿಸಿ.",
            )}
          </p>
          {example && (
            <div className="well">
              <p>
                {t(
                  "The 31 October revision changes the student deadline to 15 November 2026. The two verification dates belong to officials.",
                  "संशोधित छात्र तिथि 15 नवंबर 2026 है। अन्य तिथियाँ सत्यापन के लिए हैं।",
                  "ವಿದ್ಯಾರ್ಥಿಯ ಹೊಸ ದಿನಾಂಕ 15 ನವೆಂಬರ್ 2026. ಇತರ ದಿನಾಂಕಗಳು ಪರಿಶೀಲನೆಗಾಗಿ.",
                )}
              </p>
              {active.map((n) => (
                <a
                  className="source"
                  key={n.name}
                  href={n.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  {n.name}
                </a>
              ))}
            </div>
          )}
          {pairs.map(([a, b]) => (
            <p className="warn" key={a + "-" + b}>
              {active[a].name} · {active[b].name} ·{" "}
              {t("Possible duplicate", "संभव प्रति", "ಸಂಭಾವ್ಯ ನಕಲು")}
            </p>
          ))}
          {out.risks.map((x, i) => (
            <section className="well" key={i}>
              <b className="warn">
                <TriangleAlert /> {risks[x.code]} · {active[x.source].name}
              </b>
              <blockquote>{x.excerpt}</blockquote>
            </section>
          ))}
          {out.groups.map((g) => (
            <section className="well" key={g.field}>
              <div className="split">
                <h3>{labels[g.field] || g.field}</h3>
                <b className={g.status === "conflict" ? "warn" : "muted"}>
                  {g.status === "conflict"
                    ? t("Different values", "अलग मान", "ಬೇರೆ ಮೌಲ್ಯ")
                    : g.status === "same"
                      ? t("Values match", "मिलान", "ಹೊಂದಿಕೆ")
                      : t("One source", "एक स्रोत", "ಒಂದು ಮೂಲ")}
                </b>
              </div>
              {g.items.map((x, i) => (
                <blockquote key={i}>
                  <b>{x.value}</b> · {active[x.source].name}
                  <br />
                  {x.excerpt}
                </blockquote>
              ))}
            </section>
          ))}
          {!out.claims.length && (
            <p className="warn">
              {t(
                "No supported field found. Review the originals.",
                "उपयुक्त जानकारी नहीं मिली।",
                "ಬೆಂಬಲಿತ ವಿವರ ಇಲ್ಲ.",
              )}
            </p>
          )}
          {!!out.skipped.length && (
            <details className="well">
              <summary>
                {t("Unclear excerpts · up to 20", "अस्पष्ट अंश", "ಅಸ್ಪಷ್ಟ ಭಾಗಗಳು")}
              </summary>
              {out.skipped.map((s, i) => (
                <blockquote key={i}>{s}</blockquote>
              ))}
            </details>
          )}
        </div>
      )}
    </div>
  );
}
