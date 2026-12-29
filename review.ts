import type { Entry } from "./catalog.ts";
export type Notice = {
  body: string;
  name: string;
  link?: string;
  date?: string;
  revision?: boolean;
};
export type Claim = {
  field: string;
  value: string;
  excerpt: string;
  line: number;
  source: number;
};
const mon =
  "january february march april may june july august september october november december".split(
    " ",
  );
const month = (value: string) =>
  mon.findIndex(
    (full) =>
      full === value ||
      full.slice(0, 3) === value ||
      (value === "sept" && full === "september"),
  ) + 1;
function iso(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 &&
    y <= 2199 &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
    ? dt.toISOString().slice(0, 10)
    : "";
}
const dates =
  /\b(?:(20\d\d)-(\d\d)-(\d\d)|(\d{1,2})(?:st|nd|rd|th)?[ -]+([a-z]{3,9})[ ,.-]+(20\d\d)|([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?[ ,]+(20\d\d))\b/gi;
export function readDates(s: string) {
  return [...s.matchAll(dates)]
    .map((m) =>
      m[1]
        ? iso(+m[1], +m[2], +m[3])
        : iso(
            +(m[6] || m[9]),
            month((m[5] || m[7]).toLowerCase()),
            +(m[4] || m[8]),
          ),
    )
    .filter(Boolean);
}
export function analyze(notes: Notice[]) {
  const claims: Claim[] = [],
    risks: { code: string; source: number; excerpt: string }[] = [],
    skipped: string[] = [];
  const riskRules: [string, RegExp][] = [
    [
      "secret",
      /\b(?:send|share|forward|provide|enter|tell|give)\b.{0,50}\b(?:otp|one.time password|bank pin|cvv|password)\b/i,
    ],
    [
      "money",
      /\b(pay|transfer|deposit|refundable|processing fee|registration fee|interview fee|security fee|upi)\b.{0,50}(?:₹|INR|Rs\.?|fee|deposit|upi|[0-9]+)|(?:₹|inr|rs\.?)\s*\d+.{0,30}\b(?:fee|deposit|upi)\b/i,
    ],
    [
      "pressure",
      /\b(guaranteed (placement|job|selection)|pay immediately|within \d+ minutes|guaranteed offer|no interview)\b/i,
    ],
    ["short", /\b(?:bit\.ly|tinyurl\.com|t\.co|shorturl\.at)\//i],
    [
      "instructions",
      /\b(?:ignore (?:all )?(?:previous|prior) instructions|reveal (?:the )?system prompt)\b/i,
    ],
  ];
  if (!notes.length || notes.length > 4) throw Error("Choose 1–4 notices");
  notes.forEach(({ body }, source) => {
    if (!body.trim() || body.length > 64000)
      throw Error("Use 1–64,000 characters per notice.");
    const lines = body.split(/\r\n?|\n|(?<=[!?;])\s+|(?<=\.)\s+(?=[A-Z])/);
    for (const [i, raw] of lines.entries()) {
      const excerpt = raw.trim();
      if (!excerpt) continue;
      if (excerpt.length > 1200 || claims.length >= 240) {
        if (skipped.length < 20) skipped.push(excerpt.slice(0, 200));
        continue;
      }
      const s = excerpt.toLowerCase();
      for (const [code, pattern] of riskRules)
        if (
          pattern.test(s) &&
          !risks.some((x) => x.code === code && x.source === source)
        )
          risks.push({ code, source, excerpt });
      const add = (field: string, value: string) =>
        claims.push({ field, value, line: i + 1, source, excerpt });
      const kinds = [
        [
          "Institute verification",
          /\b(?:(?:institute|institution)(?: level)? (?:verification|validation)|verification by (?:the )?(?:institute|institution)|l1)\b/,
        ],
        [
          "District verification",
          /\b(?:district(?: level)? (?:verification|validation)|verification by (?:the )?district|l2)\b/,
        ],
        ["Payment deadline", /fee payment|payment deadline/],
        ["Correction window", /correction/],
      ] as const;
      let field =
        kinds.find(
          ([, p]) =>
            p.test(s) &&
            /verif|deadline|last date|closes?|correction|payment/.test(s),
        )?.[0] || "";
      if (
        !field &&
        /deadline|last date|apply by|applications? close|submission|submit by|closing date|apply before/.test(
          s,
        )
      )
        field =
          /renewal/.test(s) && !/fresh/.test(s)
            ? "Renewal deadline"
            : /fresh/.test(s) && !/renewal/.test(s)
              ? "Fresh deadline"
              : "Application deadline";
      if (field) {
        const found = readDates(s);
        if (
          found.length === 1 &&
          [...s.matchAll(dates)].length === 1 &&
          !/\b(?:except|unless|if|not|previously|tentative|proposed|expected|cancelled|canceled)\b|\d{1,2}:\d\d|\d\s*(?:am|pm)\b|\b(?:[01]?\d|[23]\d)[/.]\d/.test(
            s,
          )
        )
          add(field, found[0]);
        else if (skipped.length < 20) skipped.push(excerpt);
      }
      const money = s.match(
        /(?:₹|inr\b|rs\.?|\busd\b|\$)\s*([\d,]+(?:\.\d+)?)/gi,
      );
      if (money && /\b(?:salary|stipend|fee|deposit)\b/.test(s)) {
        const digits = money[0].match(/[\d,]+(?:\.\d+)?/)![0].replace(/,$/, "");
        if (
          money.length === 1 &&
          !/\d\s*(?:k|m|l|lpa|cr)\b|[−–-]\s*(?:₹|inr|rs|usd|\$)|(?:₹|inr|rs|usd|\$)\s*[-−–]|\b(?:from|up to|approximately|starts? at|starting|plus|additional|excluded|excluding|discount)\b/i.test(
            s,
          ) &&
          !/[\d%+]|gst|tax|waiv|except|unless|\bnot\b|\bif\b|\bor\b|lakhs?|crore|thousand|\d+k\b/.test(
            s.replace(money[0], ""),
          ) &&
          /^\d+(?:\.\d{1,2})?$|^\d{1,3}(?:,\d\d)*,\d{3}(?:\.\d{1,2})?$/.test(
            digits,
          ) &&
          digits.length <= 15
        ) {
          const label = s.match(
            /\b(?:(?:application|registration|interview|processing|exam|late|tuition) )?(?:fee|stipend|salary|deposit)\b/,
          )![0];
          const unit = s.match(
            /(?:\/\s*|\bper\s+)(\w+)|\b(monthly|weekly|yearly|daily|annual|annually|hourly)\b/,
          );
          const scale = unit?.[1] || unit?.[2];
          const units: Record<string, string> = {
            daily: "day",
            weekly: "week",
            monthly: "month",
            yearly: "year",
            annual: "year",
            annually: "year",
            annum: "year",
            hourly: "hour",
          };
          const currency = money[0].startsWith("$")
            ? "$"
            : money[0].startsWith("usd")
              ? "USD"
              : "INR";
          add(
            label,
            currency +
              " " +
              Number(digits.replaceAll(",", "")) +
              (scale
                ? " / " + (Object.hasOwn(units, scale) ? units[scale] : scale)
                : ""),
          );
        } else if (skipped.length < 20) skipped.push(excerpt);
      }
      if (s.includes("cgpa")) {
        const raw = s.replace(/(\d)\s*\/\s*10\b(?![.,]\d)/, "$1");
        const nums = raw.match(/\d+(?:\.\d+)?/g) || [];
        if (
          nums.length === 1 &&
          +nums[0] <= 10 &&
          !/[\-−–%]|[.,] *\d{3,}|[<>](?!=)|<|\b(?:except|unless|not|if|maximum|above)\b/.test(
            raw,
          ) &&
          /\bminimum\b|at least|>=/.test(s)
        )
          add("Minimum CGPA", String(+nums[0]));
        else if (skipped.length < 20) skipped.push(excerpt);
      }
    }
  });
  const groups = [...new Set(claims.map((c) => c.field))].map((field) => {
    const items = claims.filter((c) => c.field === field),
      unique = new Set(items.map((c) => c.value));
    const status =
      unique.size > 1
        ? "conflict"
        : new Set(items.map((c) => c.source)).size > 1
          ? "same"
          : "single";
    return { field, items, status };
  });
  return {
    claims,
    groups,
    risks,
    skipped,
    needsReview: !!(
      risks.length ||
      skipped.length ||
      groups.some((g) => g.status === "conflict") ||
      !claims.length
    ),
  };
}
// Only curated revisions from the same authority, scheme and cycle may supersede a prior date.
export function schedule(e: Entry, asOf: string) {
  const rows =
    e.timeline
      ?.filter((x) => x[0] <= asOf)
      .sort((a, b) => b[0].localeCompare(a[0])) || [];
  if (!rows.length) return [];
  return [
    "Application deadline",
    "Institute verification",
    "District verification",
  ].map((field, i) => ({
    field,
    date: rows[0][i + 1],
    was: rows[1]?.[i + 1],
    issued: rows[0][0],
    closed: rows[0][i + 1] < asOf,
  }));
}
export function similarity(a: string, b: string) {
  const shingles = (s: string) => {
    const w = s.toLowerCase().match(/[\p{L}\d]+/gu) || [];
    return new Set(w.slice(1).map((v, i) => w[i] + " " + v));
  };
  const x = shingles(a),
    y = shingles(b);
  let n = 0;
  for (const w of x) if (y.has(w)) n++;
  return n / Math.max(1, x.size + y.size - n);
}
export function duplicates(notes: Notice[]) {
  return notes.flatMap((a, i) =>
    notes
      .slice(0, i)
      .flatMap((b, j) => (similarity(a.body, b.body) > 0.74 ? [[j, i]] : [])),
  );
}
