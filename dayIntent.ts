/** Small on-device text classifier plus a deliberately conservative date/time parser.
 * The ranking corpus is authored examples. Overrides live only in the user's approved tasks.
 */
export const categories = [
  "Home",
  "Family",
  "Shop",
  "Bills",
  "Errands",
  "Personal",
] as const;
export type Category = (typeof categories)[number];
export const repeats = [
  "once",
  "daily",
  "weekdays",
  "weekly",
  "monthly",
] as const;
export const modes = ["any", "at", "by", "after"] as const;
export type Kind = (typeof modes)[number];
export type Repeat = (typeof repeats)[number];
export type Draft = {
  title: string;
  date: string;
  kind: Kind;
  time: number;
  duration: number;
  repeat: Repeat;
  category: Category;
  urgent: boolean;
};
export type Task = Draft & {
  id: string;
  done: string[];
  skip: string[];
  taught?: boolean;
};
export type Proposal = { draft: Draft; source: string; warnings: string[] };
export const examples: Record<Category, string[]> = {
  Home: [
    "clean kitchen dishes wash utensils",
    "tidy living room home",
    "sweep mop floor",
    "water plants garden",
    "cook lunch dinner prepare breakfast meal prep",
    "laundry wash clothes ironing",
    "fix leaking tap plumbing",
    "repair sink call plumber",
    "dust shelves change sheets",
    "sort recycling trash",
    "clean bathroom fridge",
    "arrange home maintenance",
    "feed dog walk pets",
    "घर साफ खाना बनाना पौधों पानी",
    "ಮನೆ ಸ್ವಚ್ಛ ಅಡುಗೆ ಗಿಡಗಳಿಗೆ ನೀರು",
  ],
  Family: [
    "school pickup collect daughter son kids child",
    "school drop kids bus",
    "take dad to clinic",
    "call dad mum mom parents grandparents",
    "doctor appointment checkup family dental visit",
    "take grandma hospital appointment",
    "help children with homework",
    "visit mother father care",
    "meet teacher parent meeting",
    "check on neighbour aunt sister",
    "pick up brother from school",
    "caregiver visit grandpa",
    "माँ पापा परिवार स्कूल बच्चे डॉक्टर",
    "ಅಮ್ಮ ಅಪ್ಪ ಶಾಲೆ ಮಕ್ಕಳು ವೈದ್ಯರು",
  ],
  Shop: [
    "call supplier order stock",
    "finish invoice client payment",
    "send quote customer follow up",
    "check inventory restock store",
    "pack orders delivery dispatch",
    "confirm vendor shipment",
    "open shop cash sales register",
    "order products wholesale",
    "deliver parcel customer",
    "freelance project client design feedback",
    "business review accounts receipts",
    "supplier follow up invoice",
    "ग्राहक दुकान माल ऑर्डर",
    "ಅಂಗಡಿ ಗ್ರಾಹಕ ಆರ್ಡರ್",
  ],
  Bills: [
    "pay electricity bill",
    "pay rent landlord",
    "water bill gas connection",
    "recharge phone mobile plan",
    "renew insurance subscription",
    "pay card statement",
    "check internet broadband bill",
    "electric power bill payment",
    "monthly rent transfer",
    "pay fees renewal",
    "pay loan emi tax",
    "pay maintenance dues",
    "बिल बिजली किराया भुगतान",
    "ಬಿಲ್ ವಿದ್ಯುತ್ ಬಾಡಿಗೆ",
  ],
  Errands: [
    "buy milk rice vegetables groceries fruit",
    "collect parcel post office",
    "pick up groceries store market",
    "bank deposit atm",
    "go shopping pick supplies",
    "drop off package courier",
    "take bike car service mechanic",
    "fill fuel petrol",
    "return library books",
    "pickup order bakery",
    "buy bread eggs fruits",
    "collect clothes tailor",
    "सब्जी खरीद दूध बाजार",
    "ತರಕಾರಿ ಹಾಲು ಖರೀದಿ ಮಾರುಕಟ್ಟೆ",
  ],
  Personal: [
    "exercise gym workout",
    "go for a walk",
    "swim run cycle yoga",
    "read book practice music",
    "meditate journal stretch",
    "call friend meet friends",
    "plan trip train booking tickets",
    "rest break nap",
    "study language course",
    "book haircut regular routine",
    "draw painting write",
    "review personal goals",
    "टहलना व्यायाम आराम",
    "ನಡಿಗೆ ವ್ಯಾಯಾಮ ವಿಶ್ರಾಂತಿ",
  ],
};
const stop = new Set(
  "a an the in on my to for is of from at this today tomorrow by with every me and please".split(
    " ",
  ),
);
const tokens = (text: string) =>
  Array.from(
    new Set(
      (text.toLowerCase().match(/[\p{L}\p{M}]+/gu) || []).filter(
        (w) => !stop.has(w),
      ),
    ),
  );
export function train(history: Task[] = []) {
  const counts = new Map<Category, Map<string, number>>(),
    vocab = new Set<string>();
  const totals = new Map<Category, number>();
  function add(cat: Category, text: string, weight = 1) {
    const bucket = counts.get(cat)!;
    for (const word of tokens(text)) {
      bucket.set(word, (bucket.get(word) || 0) + weight);
      totals.set(cat, (totals.get(cat) || 0) + weight);
      vocab.add(word);
    }
  }
  for (const cat of categories) {
    counts.set(cat, new Map());
    for (const line of examples[cat]) add(cat, line);
  }
  for (const task of history.filter((t) => t.taught).slice(-80))
    add(task.category, task.title, 4);
  return (text: string): Category => {
    const ws = tokens(text).filter((w) => vocab.has(w));
    if (!ws.length) return "Personal";
    const score = (c: Category) =>
      ws.reduce(
        (s, w) =>
          s +
          Math.log(
            ((counts.get(c)!.get(w) || 0) + 0.35) /
              (totals.get(c)! + 0.35 * vocab.size),
          ),
        0,
      );
    return [...categories].sort((a, b) => score(b) - score(a))[0];
  };
}
export const pad = (n: number) => String(n).padStart(2, "0");
export const keyOf = (d: Date) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
export const dateOf = (s: string) => new Date(s + "T12:00:00");
export const offset = (s: string, n: number) => {
  const d = dateOf(s);
  d.setDate(d.getDate() + n);
  return keyOf(d);
};
export const validDay = (s: unknown): s is string =>
  typeof s === "string" &&
  /^(?:19|20|21)\d{2}-\d\d-\d\d$/.test(s) &&
  keyOf(dateOf(s)) === s;
export const clock = (m: number) => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
export const minutesOf = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};
export const niceTime = (n: number) =>
  (Math.floor(n / 60) % 12 || 12) +
  ":" +
  pad(n % 60) +
  (n % 1440 >= 720 ? " pm" : " am");
export const shortDate = (s: string) =>
  dateOf(s).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
const week = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const phrase = (s: string) => s.toLowerCase().trim().replace(/\s+/g, " ");
export function parseNote(
  raw: string,
  today: string,
  selected = today,
  history: Task[] = [],
  now = new Date(),
): Proposal[] {
  if (!raw.trim() || raw.length > 4000)
    throw Error("Add a note of up to 4,000 characters.");
  const lines = raw
    .split(
      /(?:\r?\n|;|\s+then\s+|(?:,|\s+and)\s+(?=(?:buy|pay|send|call|book|clean|collect|pick up|drop off|check|visit|walk|order|deliver|finish|prepare|take|water|meet|wash|renew|pack|read|go to)\b))/i,
    )
    .map((s) => s.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ""))
    .filter(Boolean);
  if (!lines.length || lines.length > 16)
    throw Error("Plan from 1 to 16 tasks at a time.");
  const predict = train(history);
  return lines.map((source) => {
    if (source.length > 240)
      throw Error(
        "Keep each task under 241 characters. Use a new line for each one.",
      );
    const warnings: string[] = [];
    let title = source
        .trim()
        .replace(
          /^(?:please\s+)?(?:remind me to|i need to|i have to|please)\s+/i,
          "",
        ),
      date = selected,
      kind: Kind = "any",
      time = 0,
      duration = 0,
      repeat: Repeat = "once";
    const urgent = /\b(?:urgent(?:ly)?|important|asap|priority)\b|!$/.test(
      title.toLowerCase(),
    );
    title = title.replace(
      /\b(?:urgent(?:ly)?|important|asap|high priority)\b:?\s*/gi,
      "",
    );
    title = title.replace(
      /\b(daily|every day|weekdays|every weekday|weekly|every week|monthly|every month)\b/gi,
      (_, term) => {
        repeat = (
          {
            daily: "daily",
            "every day": "daily",
            weekdays: "weekdays",
            "every weekday": "weekdays",
            weekly: "weekly",
            "every week": "weekly",
            monthly: "monthly",
            "every month": "monthly",
          } as Record<string, Repeat>
        )[phrase(term)];
        return " ";
      },
    );
    let dates = 0;
    let times = 0;
    const dateDeadline =
      /\bby\s+(?:today|tomorrow|tonight|day after tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{4}-\d\d-\d\d|\d{1,2}\s+[a-z]{3,})\b/i.test(
        title,
      );
    if (
      /\b(?:today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\s+\d{1,2}\s*[!.]?$/i.test(
        title,
      )
    )
      warnings.push("Check the time, including am or pm.");
    const choose = (s: string) => {
      dates++;
      if (validDay(s)) date = s;
      else warnings.push("Check the calendar date.");
    };
    title = title.replace(
      /\b(?:on\s+|by\s+)?(day after tomorrow|tomorrow|today|tonight|yesterday)\b/gi,
      (_, s) => {
        choose(
          offset(
            today,
            (
              {
                "day after tomorrow": 2,
                tomorrow: 1,
                today: 0,
                tonight: 0,
                yesterday: -1,
              } as Record<string, number>
            )[phrase(s)],
          ),
        );
        return " ";
      },
    );
    title = title.replace(
      /\b(?:(every|next|this|by|on)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/gi,
      (_, when, w) => {
        const day = week.indexOf(phrase(w)),
          extra = (day - dateOf(today).getDay() + 7) % 7;
        choose(
          offset(today, extra || (when?.toLowerCase() === "next" ? 7 : 0)),
        );
        if (when?.toLowerCase() === "every") repeat = "weekly";
        return " ";
      },
    );
    title = title.replace(/\b(?:(?:on|by)\s+)?(\d{4}-\d\d-\d\d)\b/g, (_, d) => {
      choose(d);
      return " ";
    });
    title = title.replace(
      /\b(?:(?:on|by)\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{4}))?\b/gi,
      (_, d, m, y) => {
        const suffix =
          "-" + pad(months.indexOf(phrase(m).slice(0, 3)) + 1) + "-" + pad(+d);
        let year = Number(y || today.slice(0, 4));
        if (!y && year + suffix < today) year++;
        choose(year + suffix);
        return " ";
      },
    );
    title = title.replace(
      /\b(?:(?:on|by)\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)(?:\s+of)?\b/gi,
      (full, n) => {
        if (!/\b(on|by|the)\b/i.test(full) && (repeat as Repeat) !== "monthly")
          return full;
        const ref = dateOf(today);
        for (let i = 0; i <= 2; i++) {
          const trial = new Date(ref.getFullYear(), ref.getMonth() + i, +n, 12);
          if (trial.getDate() === +n && keyOf(trial) >= today) {
            choose(keyOf(trial));
            return " ";
          }
        }
        warnings.push("Check the day of the month.");
        return full;
      },
    );
    title = title.replace(
      /\bin\s+(\d{1,3})\s*(minutes?|mins?|hours?|hrs?)\b/gi,
      (_, n, u) => {
        if (keyOf(now) !== today || Number(n) < 1)
          warnings.push("Set the exact time for this reminder.");
        else {
          const at = new Date(
            now.getTime() + Number(n) * (/^(?:h)/i.test(u) ? 60 : 1) * 60000,
          );
          choose(keyOf(at));
          times++;
          kind = "at";
          time = at.getHours() * 60 + at.getMinutes();
        }
        return " ";
      },
    );
    if (dates > 1) warnings.push("More than one date. Choose one.");
    if (date < today) warnings.push("This date has passed.");
    if (
      /\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?\b/.test(
        title.replace(/(?:₹|\brs\.?|\binr)\s*[\d,.]+/gi, ""),
      ) ||
      /\b(?:next week|next month|weekend|in \d+ days?|every other|fortnight|yearly)\b/i.test(
        title,
      )
    )
      warnings.push("Set the date or repeat pattern manually.");
    title = title.replace(
      /\b(?:for\s+)?(\d{1,3})\s*(minutes?|mins?|hours?|hrs?)\b/gi,
      (_, n, u) => {
        if (+n === 0) warnings.push("Check the task duration.");
        duration += Number(n) * (/^h/i.test(u) ? 60 : 1);
        return " ";
      },
    );
    if (duration > 720) {
      warnings.push("Split tasks longer than 12 hours.");
      duration = 0;
    }
    title = title.replace(
      /\b(?:(at|by|before|after|from)\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/gi,
      (full, word, h, m, ap, idx, whole) => {
        if (!word && !ap && m == null) return full;
        if (/(?:₹|\binr|\brs\.?)\s*$/i.test(whole.slice(0, idx))) return full;
        if (
          (!ap && m == null) ||
          +h > 23 ||
          Number(m || 0) > 59 ||
          (ap && (+h < 1 || +h > 12))
        ) {
          warnings.push("Check the time, including am or pm.");
          return full;
        }
        times++;
        const hour = ap
          ? (Number(h) % 12) + (ap.toLowerCase() === "pm" ? 12 : 0)
          : Number(h);
        const k = word?.toLowerCase();
        kind =
          k === "after"
            ? "after"
            : k === "before" || k === "by" || dateDeadline
              ? "by"
              : "at";
        time = hour * 60 + Number(m || 0);
        return " ";
      },
    );
    if (/\b(?:at|by|after|from|before)\s+\d{1,2}:\d{1}\b/i.test(title))
      warnings.push("Check the time, including am or pm.");
    if (times > 1)
      warnings.push("Multiple times found. Choose one start or deadline.");
    if (
      !times &&
      /\b(?:morning|evening|afternoon|tonight|noon|midnight)\b/i.test(source)
    )
      warnings.push("Choose a time for this part of the day.");
    if (/\b(?:don't|do not|never|cancel|skip)\b/i.test(source))
      warnings.push("Check whether you want to add this task.");
    title = title
      .replace(/\s+/g, " ")
      .replace(/^[\s,:!-]+|[\s,.!;-]+$/g, "")
      .trim();
    if (!title) {
      title = source;
      warnings.push("Give this task a name.");
    }
    const category = predict(title);
    if (!duration)
      duration =
        /\b(call|pay|email|text|message|check|confirm|send|renew)\b/i.test(
          title,
        )
          ? 10
          : category === "Errands"
            ? 30
            : category === "Family"
              ? 30
              : category === "Home"
                ? 25
                : 20;
    if ((repeat as Repeat) === "weekdays")
      while ([0, 6].includes(dateOf(date).getDay())) date = offset(date, 1);
    return {
      source,
      draft: { title, date, kind, time, duration, category, urgent, repeat },
      warnings: Array.from(new Set(warnings)),
    };
  });
}
export function sameTitle(a: string, b: string) {
  return (
    phrase(a).replace(/[^\p{L}\p{M}\d]/gu, "") ===
    phrase(b).replace(/[^\p{L}\p{M}\d]/gu, "")
  );
}
