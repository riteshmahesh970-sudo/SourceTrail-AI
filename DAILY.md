# SourceTrail Daily

**Make a plan from a messy list. See what fits, what clashes, and what still needs a decision.**

![A mountain skyline at dusk](skyline.webp)

Choose **My day** in [SourceTrail V9](README.md) to open the planner. Select **Opportunities** for jobs, scholarships, notice checks and the V7 research team. See the [Opportunities guide](OPPORTUNITIES.md) for those features.

## Try a real day

Open **SourceTrail-V9.html** in a current browser with JavaScript enabled. On Android, use **Open with** and select a browser if your file manager only previews the file. The standalone planner runs offline without an account, API key, model download or server.

1. Tap **Clash** and review the three proposed tasks. They are examples for tomorrow. Tap **Add 3 tasks**.
2. Compare the 4 pm plumber visit and 4:15 pm pickup. Tap **Ask my plan** and select **Any clashes tomorrow?** Tap a result to return to its day.
3. Try the pickup's suggested move. Approval changes only your local plan. Contact the other person yourself if an appointment must be rearranged.
4. Use the circle to mark a task done. **Undo** reverses the latest change while the message is visible. Tap a title to edit or delete.
5. For a fresh start, go to **Planner settings → Clear Daily data**. This removes **all** Daily tasks in this browser, including your own. Use a backup first if you have any real tasks.

## Everyday examples

Paste one task per line and choose **Plan tasks**. Check dates and estimated minutes before saving.

| For | Try typing |
| --- | --- |
| A household | Pay ₹850 electricity bill by Friday at 5 pm |
| A caregiver | Take Dad to his appointment tomorrow at 10 am for 45 minutes |
| A small shop | Call supplier tomorrow by 11 am |
| A freelancer | Urgent send invoice tomorrow by 6 pm |
| A home gardener | Water plants every weekday at 7 am for 10 minutes |
| Someone managing errands | Collect parcel tomorrow after 3 pm for 20 min |
| Someone building a routine | Go for a walk daily at 6 pm for 30 minutes |

For recurring bills, try “Pay rent every month on the 1st”. Monthly routines anchored to the 31st use the last day of shorter months and return to the 31st when possible. Editing a series changes the whole routine. Moving one problem occurrence creates a separate one-time task. The other dates keep their original rules.

### Ask your plan

- **Which bills are due this week?** lists open tasks in the Bills category through Sunday. A category can be wrong. Review it before trusting the list.
- **What is overdue?** lists unfinished one-time tasks from earlier days. Look under **My day** for **Find a new time**.
- **What can I do in 15 minutes?** tries a short task at the next planning boundary while protecting other scheduled work.
- **When am I free for 45 minutes tomorrow?** finds the first available block. Tap it to draft a new task without saving it.
- **What's next?** shows the next scheduled task on the selected date. Check **Needs attention** separately.

This is a local English question interface. Queries support today, tomorrow, this week, next week and the next seven days. Without a date the selected day is used. The results show up to 20 matches. There is no open-ended chat, external calendar read access, financial account access or web lookup in Daily.

## How it works

| Step | Local implementation | Safeguard |
| --- | --- | --- |
| Interpret a note | [dayIntent.ts](dayIntent.ts) uses an English parser and a small multinomial Naive Bayes classifier trained on hand-written examples for six areas. | Review every draft. Recognized ambiguities and possible duplicates prompt for confirmation. |
| Adapt | Enable **Learn from my area corrections** to give extra weight to up to 80 retained corrected tasks. | Off by default. Disabling it clears the training flags in the current plan. Older backups may still contain them. |
| Schedule | [dayPlan.ts](dayPlan.ts) compares four greedy orderings. Each scheduled flexible task scores 100, with an extra 450 for priority and 120 for a finish-by time. | Fixed appointments stay in place. A clash or missed deadline is shown separately. Alternative times require approval. This heuristic can miss better schedules. |
| Suggest a short task | A trial schedule checks up to six candidates for a chosen time budget. | No suggestion if a trial would displace previously scheduled work or overrun a fixed slot. |
| Answer | [dayAnswers.ts](dayAnswers.ts) routes supported requests to schedule, conflict, category, free-time and overdue queries. [AskDay.tsx](AskDay.tsx) links answers to the relevant date or draft. | Questions never add tasks automatically. Every answer depends on saved entries. |
| Review and store | [DailyDesk.tsx](DailyDesk.tsx) and [DayEditor.tsx](DayEditor.tsx) manage task approval, completion, local backup, restore and calendar export. | A warning appears if browser storage fails. |

## Limits and privacy

- Tasks are personal to this browser and origin, stored **unencrypted**. The hosted preview, offline file, desktop app and original V7 each have separate storage. There is no automatic cross-device sync. Reopening a local file can lose state in some browsers.
- Use **Planner settings → Back up** for a JSON copy. **Restore** replaces the Daily planner after confirmation. Keep backup and calendar files private. Daily can hold 500 task records. Backups are limited to 2 MB. Avoid passwords, payment credentials or sensitive medical details.
- The hosted app needs a connection to open. Task text and planner questions are processed in your browser. The separate Opportunities tools can contact public sources when requested, including through an enabled Autopilot schedule. Their browser and speech behavior is covered in the [Opportunities guide](OPPORTUNITIES.md).
- Use explicit English dates and times. For example, use “5 January at 5 pm” or “2027-01-05 at 17:00”. Up to 16 tasks per note, 240 characters per task and 4,000 per note. The parser can miss negations, incomplete dates, unusual wording, multiple time constraints and context shared across lines. A day without a time is a planning date. **Finish by** is a same-day cutoff.
- Default flexible hours are 08:00–21:00. The plan updates while open. Flexible slots can shift until fixed or completed. Existing tasks in other apps, travel, opening hours and external deadlines are unknown. Split overnight tasks into separate days. Moving a task changes only its saved timing. No bills are paid, messages sent or bookings changed.
- **Show upcoming appointments in this tab** shows fixed appointments due in the next ten minutes while Daily is open. **Export day to calendar** creates an ICS snapshot of that day's scheduled, unfinished, non-conflicting tasks with ten-minute alarms and floating local times. Import the file in your calendar. Your calendar controls alerts. Later edits do not sync, and re-importing may duplicate events. Use a dedicated reminder for time-critical duties.

## Desktop and development

The ZIP has a prebuilt interface, an offline HTML file, source and tests. Windows users with Python 3.12 can extract the ZIP and run **Start-SourceTrail.cmd**. First launch installs Python dependencies. The desktop preview defaults to [127.0.0.1:8736](http://127.0.0.1:8736) with a separate board cache under `~/SourceTrail-V8`. The original release defaults to port 8734.

For a source build, use Node 24 and Python 3.12. Set up a Python virtual environment first.

```sh
npm ci
npm run build
python -m pip install -r requirements.txt
python server.py
```

The build writes the offline HTML, desktop template, web Worker and optional Opportunities runner to `dist/`. The standalone phone file in the ZIP is a copy of the offline build.

## Verification

```sh
npm test
npm run test:daily
python -m unittest discover -s tests -v
python evaluate.py
```

The earlier Daily preview passed **151 Node tests and 36 Python tests** in the development environment. Node includes [23 planner tests](tests/day.test.ts) and [9 packaged Daily interface tests](tests/day-ui.test.ts). One test checks 100 generated schedules for overlap, placement and accounting errors. The focused Daily suite reruns the 23 planner tests with coverage. Its measured **99.77% line and 97.62% branch coverage** applies only to `dayIntent.ts`, `dayPlan.ts` and `dayAnswers.ts`. These figures measure code exercised by tests. They do not measure real-world understanding or scheduling accuracy.

The separate Python evaluation covers the bundled Opportunities search and citations. Browser checks covered narrow Chrome layouts and an interactive schedule. Physical phone testing and a user study remain outstanding.

Code is available under the [MIT license](LICENSE). Bundled fonts and third-party libraries retain their own notices in the compiled HTML.
