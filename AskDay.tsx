import { useState, useMemo } from "react";
import { ArrowUpRight, MessageCircleQuestion, Search } from "lucide-react";
import { Modal } from "./ui.tsx";
import { answerPlan, type AnswerRow } from "./dayAnswers.ts";
import type { Desk } from "./dayPlan.ts";
import { shortDate } from "./dayIntent.ts";
const prompts = [
  "What's next?",
  "Which bills are due this week?",
  "Any clashes tomorrow?",
  "What fits in 15 minutes?",
  "When am I free for 45 minutes tomorrow?",
  "What is overdue?",
];
export function AskDay({
  initial,
  desk,
  day,
  now,
  open,
  close,
}: {
  initial: string;
  desk: Desk;
  day: string;
  now: Date;
  open: (row: AnswerRow) => void;
  close: () => void;
}) {
  const [input, type] = useState(initial);
  const [query, ask] = useState(initial);
  const result = useMemo(
    () => (query ? answerPlan(query, desk, day, now) : null),
    [query, desk, day, now],
  );
  return (
    <Modal title="Ask my plan" close={close}>
      <div className="dd-ask">
        <p>
          Ask about tasks saved in Daily. Questions without a date use{" "}
          {shortDate(day)}. Answers stay on this device.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input.trim());
          }}
        >
          <input
            type="search"
            value={input}
            onChange={(e) => {
              type(e.target.value);
              ask("");
            }}
            maxLength={240}
            aria-label="Ask about saved tasks"
            placeholder="What’s due tomorrow?"
            required
          />
          <button className="primary" aria-label="Check my plan">
            <Search />
          </button>
        </form>
        <div role="status">
          {result && (
            <div className="dd-answer">
              <h3>{result.title}</h3>
              <p>{result.summary}</p>
              {result.rows.map((r, i) => (
                <button key={i} onClick={() => open(r)}>
                  <span>
                    {r.title}
                    <small>{r.detail}</small>
                  </span>
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          )}
        </div>
        <h3 className="row">
          <MessageCircleQuestion />
          Try a question
        </h3>
        {prompts.map((s) => (
          <button
            className="text"
            key={s}
            onClick={() => {
              type(s);
              ask(s);
            }}
          >
            {s}
          </button>
        ))}
      </div>
    </Modal>
  );
}
