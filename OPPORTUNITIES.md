<div align="center">

# SourceTrail AI

**Find internships and scholarships. Check the evidence. Keep track of what changed.**

[![Checks](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/actions/workflows/check.yml/badge.svg)](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/actions/workflows/check.yml)
![Version](https://img.shields.io/badge/version-7.0.0-ffbd75)
![Python](https://img.shields.io/badge/Python-3.12-17515b)
![React](https://img.shields.io/badge/React-19-17515b)
![License](https://img.shields.io/badge/code-MIT-64af9a)

[Phone download](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/releases/latest/download/SourceTrail-Mobile-v7.html) · [Desktop bundle](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/releases/latest/download/SourceTrail-AI-v7.zip) · [Autopilot](#autopilot) · [Meet the agents](#the-agent-team) · [How the checks work](#how-the-checks-work) · [Pilot plan](PILOT.md)

![An illuminated mountain ridge beneath the night sky](skyline.webp)

</div>

A class group shares a scholarship extension. The PDF lists three dates. **Which deadline is yours?** SourceTrail can put the two notices side by side, separate the application deadline from verification dates, and show the excerpts behind each finding.

## Try it in a minute

In [SourceTrail V9](README.md), use **Opportunities** to enter this workspace. The badges and download links above refer to the original V7 release. The desktop port and file paths below refer to this preview.

1. Download the phone HTML and open it in a current browser with JavaScript enabled. Some Android file managers show a static preview. Choose **Open with** and select a browser.
2. Open **Agents → ISRO → Run team**. Inspect the evidence behind each option. Run **Explore Microsoft** to see how two descriptions of the target audience can disagree.
3. Choose **Check notices → Try revised scholarship dates**. Inspect the two linked notices. This is a historical example.
4. In **Discover**, search for **AI internships**. Compare two options. Open the original posting and confirm the location, date, pay and eligibility.
5. Save one item. Choose a stage, tick a task, and set a reminder. Import the calendar file to use your device’s calendar.

The included index was collected **29 December 2026**. It contains **106 entries from 10 employer boards** and **13 manually curated guides**, including historical material and a fee advisory. Openings may have changed. A guide explains a programme and does not establish an active application window.

## Autopilot

**Set one goal and let the team repeat the review.** On your phone, open **Agents**, enter **AI internships**, choose a frequency and press **Start Autopilot**. The first run starts immediately. Turn on **Use agent memory** before starting if you want ratings and previous checks to influence later reviews.

- **Every 30 minutes, every 3 hours or daily.** The app checks for due work while visible, even on another SourceTrail screen. Missed intervals collapse into one review when the app reopens. A phone browser can suspend inactive tabs. This edition needs an open app for execution.
- **Find new postings.** On the hosted or desktop edition, select **Refresh all 10 public boards before each run** to fetch new listings. Separately, **Check up to 3 sources online** checks shortlisted candidates against source data. Both choices are off by default. The downloaded phone edition uses the bundled index.
- **See what changed.** A summary shows new picks, removals and items held for review. **View latest review** opens the full report in the running tab. Only the latest six summaries and current warning IDs persist. Changes in ranking, filters or evidence can move a result off the list. That alone says nothing about whether applications closed.
- **Control the schedule.** Use **Check now**, **Pause Autopilot**, **Resume Autopilot** or **Delete schedule**. The schedule captures your options when you start it. Manual settings can then be different. To change a schedule, delete it and start another. Profile edits apply to subsequent reviews.
- **Recover from outages.** Partial board refreshes retain the prior records for failed boards and show a warning. A full outage during board discovery keeps the previous summary and schedules another attempt in 15 minutes. An automatic review has a 90-second time limit including board discovery.
- **Keep data local.** The goal, settings and summaries are saved unencrypted in this browser separately from role memory. Blocked storage limits scheduling to the active session. Pause or delete the schedule before clearing notebooks to prevent future scheduled writes. The profile reset also removes the schedule. Change alerts use the app and, if already enabled, browser notifications.

### Run with the browser closed

With Node 24, use the prebuilt ZIP or run `npm ci` and `npm run build` first. The optional standalone runner uses the same team and a separate local workspace. It runs immediately and repeats while the process and computer are running. Use Ctrl+C to stop it.

```bash
node dist/autopilot.cjs "ISRO" --once
node dist/autopilot.cjs "AI internships" --every 180 --remember --refresh
```

The second command checks public employer boards every three hours. Omit `--refresh` for the local index. The runner uses local policies, an empty profile and its own optional notebooks. It does not read browser settings or run live guide checks. Inspect `~/SourceTrail-V8/autopilot/review.json` for the latest full review and `schedule.json` for local state. Run only one instance per home directory. A different goal starts a new history. These files are unencrypted and separate from the browser reset.

## The agent team

Give the team a subject, employer or place. It returns up to three suggestions, separates items needing review and shows **Agent handoffs** with the records each agent considered. A listing can still have unknown requirements. Confirm the details before applying.

| Agent | What it decides | What it can remember |
| --- | --- | --- |
| Supervisor | Start with five or nine candidates and recheck exclusions before presenting results | Whether the previous shortlist was full |
| Research | Choose keyword or TF-IDF search, try the other method if needed and find replacements | Reviewed IDs and search methods |
| Verification | Check source references and prioritize guides or postings for optional online comparison | Index checks, posting dates, page fingerprints and unresolved changes |
| Risk | Look for warning signs and request one more source check when available | Earlier warnings by ID |
| Career | Rank by listed requirements, interests and similarity to rated opportunities | Explicit **Helpful** and **Not for me** ratings |
| Critic | Hold expired, conflicting or flagged results and ask for alternatives | Previous decisions by ID |

```mermaid
flowchart TD
  S["Supervisor"] -->|scope| R["Research"]
  R -->|candidates| V["Verification"]
  V -->|source checks| K["Risk"]
  K -->|additional check| V
  K -->|warnings| C["Career"]
  C -->|ranking| A["Critic"]
  A -->|find replacements| R
  A -->|reviewed results| S
  S -->|final checks| P["Shortlist and items to review"]
```

### Try a second run

Turn on **Use agent memory**, run **ISRO** and mark the second suggestion **Helpful**. Run it again and inspect the Career handoff. The ranker compares a listing’s terms with the average vectors of helpful and dismissed examples. With **Prefer unseen matches** selected, Research prioritizes new records within the matching set. Ratings cannot override exclusions.

**Manage memory** shows per-agent counts and lets you erase one role or the entire team. Each role gets a separate local notebook with up to 80 entries. The notebooks share unencrypted browser storage. They exclude raw search text, profile fields and notice contents. Leaving the Agents view switches off memory for manual reviews until you opt in again. Autopilot uses the setting saved with the schedule. Stored entries remain until cleared or evicted. If the browser blocks storage the current run can still finish. The JSON export includes the goal, matching interests, evidence and handoffs. Review it before sharing.

### How much autonomy does this give the team?

A run starts when you press **Run team** or a scheduled goal becomes due. Six local software agents choose from a limited set of actions using search, scoring and decision rules. They exchange typed messages and can send work back for another pass. The app runs without a language model. The desktop edition can optionally use one local Ollama model for tool choices.

- A review can inspect up to 19 candidates over three batches, with 26 agent turns, up to eight optional planning decisions and a 60-second limit for manual reviews. **Stop** cancels the review. Notebook writes are staged until completion.
- Online checks are off by default. The team can request up to three distinct source comparisons per run. Optional Autopilot board discovery happens separately before that review. A guide can link to two pages. A board check can cover several listings. **Index only** means the team used stored evidence. Live comparisons can detect a change but cannot establish the truth of a claim.
- The first live guide check sets a baseline. With memory enabled, an unresolved change or missing posting stays flagged during offline checks while its entry is retained. Recheck online or clear Verification history after reviewing the source.
- The agents cannot invent new source URLs, contact employers or submit applications. Look at **Needs review** and open each original source yourself.

## Choose your edition

| Capability | Phone HTML | Hosted Worker | Desktop |
| --- | :---: | :---: | :---: |
| Search the included index, compare up to three, track applications | Yes | Yes | Yes |
| Review pasted notices, TXT, MD and text PDFs locally | Yes | Yes | Yes |
| Check listed profile criteria and simulate a CGPA change | Yes | Yes | Yes |
| Recurring reviews while the app is open | Yes | Yes | Yes |
| Standalone runner with Node 24 | — | — | Yes |
| Six-agent reviews, feedback, local memory and handoff export | Yes | Yes | Yes |
| Browser research brief with cited sources | Yes | Yes | Yes |
| Refresh selected public sources online | — | Yes | Yes |
| Optional checks every 30 minutes while the tab is active | — | Yes | Yes |
| Python retrieval graph, optional Ollama ordering and agent tool choices, SQLite history | — | — | Yes |

No API key is needed. English, Hindi and Kannada are available for core navigation and controls. The index retains original source languages. A small alias dictionary covers selected multilingual search terms. Notice extraction uses English rules. Detailed agent messages are in English.

The moving compass uses Three.js with WebGL 2. Devices without graphics support get an animated SVG compass. Motion can be paused, follows the system's reduced motion setting on load, and the 3D rendering loop stops while hidden.

## Run the desktop edition

The release ZIP contains a prebuilt interface. On Windows with Python 3.12 installed, extract it and double-click **Start-SourceTrail.cmd**. The first launch needs internet access to install Python dependencies. Keep the terminal open while using the app.

For a source checkout use Node 24 and Python 3.12. Run the following from the project directory. The first two lines build the interface and can be skipped for the prebuilt ZIP.

```bash
npm ci
npm run build
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python server.py
```

On Windows Command Prompt activate with `.venv\Scripts\activate.bat`. The desktop app listens on [127.0.0.1:8736](http://127.0.0.1:8736). Use Ctrl+C to stop it. Additional examples follow.

```bash
python server.py --no-browser --port 8736 --db ./personal/boards.sqlite3
python server.py --watch-minutes 30
python pipeline.py "Explore Microsoft India"
```

Use `python server.py --ollama MODEL_NAME` only if you already have a local model served by Ollama on port 11434. For **Research brief**, the model receives the query and candidate titles and may reorder existing IDs. For **Agents**, select **Use local Ollama for tool choices**. A separate LangGraph policy sends the role, bounded counts and a proposed action to the local model. Free text and document contents are excluded from this policy. It validates choices against a role-specific list and can retry malformed output once. If planning fails the agents finish with local rules. A running desktop process is required for background board checks. It checks immediately, then on the configured interval of at least 15 minutes. Browser notifications are optional and device dependent.

## How the checks work

| Stage | Implementation | What to inspect |
| --- | --- | --- |
| Autopilot | Interval scheduling, change summaries, retries and browser-free operation | [Scheduler](autopilot.ts), [Controls](AutopilotView.tsx), [Runner](watch-goal.ts) |
| Agents | Role policies, typed handoffs, TF-IDF and relevance feedback | [Agents](agents.ts), [Tools](agentTools.ts), [Memory](agentMemory.ts), [Local planner](agent_policy.py), [Team view](TeamView.tsx) |
| Discover | React, TypeScript, local keyword ranking | [Catalog](catalog.ts), [guides](programs.json), [boards](boards.json) |
| Review notices | Evidence excerpts, role-specific deadlines, amounts, minimum CGPA, warning rules, duplicate clues | [Parser](review.ts), [PDF import](notices.tsx) |
| Compare | Known requirements, unknown values, alternative criteria, saved stages and calendar reminders | [Matching](matching.ts) |
| Track changes | Per-source snapshots, additions, revisions and disappeared items | [Browser history](watch.ts), [SQLite monitor](feeds.py) |
| Research on desktop | LangChain documents, TF-IDF and truncated SVD, LangGraph, FastAPI | [Graph](pipeline.py), [API](server.py) |
| Serve the website | Bundled interface and allowlisted public-source requests | [Worker](worker.ts), [Build](build.mjs) |

```mermaid
flowchart TD
  Q["Question"] --> T["Normalize terms"]
  T --> R["Retrieve up to twelve candidates"]
  R --> S["Select up to six records"]
  S --> V["Attach stored excerpts and links"]
  S --> C["Flag uncertainty and missing evidence"]
  V --> B["Cited research brief"]
  C --> B
```

On desktop, run a search without additional filters, then select **Research brief** to use the graph. In a research brief the optional model can only rank. The brief assembles stored evidence. The browser uses keyword matching for saved items, filtered views and web or offline editions. The desktop graph can include partial term matches and labels them. Retrieval quality depends on a small, selected index.

### Source freshness

- The board monitor reads public Greenhouse feeds defined in [boards.json](boards.json). It selects early-career titles heuristically. The included fields are title, employer, location, timestamp and a source link. Senior positions can slip through and relevant roles can be missed.
- A successful fetch can show an item missing. A missing item alone does not prove the role closed. Failed refreshes keep the prior snapshot. The desktop monitor reuses successful checks for two minutes.
- Saving a guide enables page comparisons when the user refreshes. The first successful check establishes a baseline. A changed page or PDF fingerprint is a cue for manual review. Dynamic content can trigger false positives. The programme summary and rules remain editorial.
- To review new seed data run `node --import tsx snapshot.ts` **in a working branch**. It replaces [listings.json](listings.json) after the feeds load. Check changes and update the collection date in [catalog.ts](catalog.ts) before building.

## Privacy and limits

- Pasted text and imported documents stay in the tab. Leaving **Check notices** clears its draft. Review up to four inputs, 64,000 characters per input, 8 MiB per file and 20 pages per PDF. PDFs need extractable text on every page. There is no scan OCR. Use trusted files and keep your browser updated.
- The browser stores profile fields, up to eight recent searches, saved tasks and refresh history locally when storage is available. This storage is unencrypted. **Profile → Delete all local app data** clears Opportunities data including agent notebooks. Daily has its own reset. Desktop board history is a separate SQLite file under `~/SourceTrail-V8` by default. Exports can contain private text. Keep them private.
- Live refresh contacts public sources through the host. Source links open external sites. Optional speech features depend on the browser and OS and may use external services. Avoid speaking or typing secrets. The desktop service is for loopback use on a trusted machine.
- A match only covers the conditions displayed. Missing facts remain unknown. Dates with times, exceptions or ambiguous formats may need manual review. Similarity and warning patterns can miss scams or flag innocent wording. Keep OTPs, passwords and payment details out of the app. The tool cannot authenticate documents, certify eligibility, guarantee work, or submit an application.
- Profile and saved items are specific to a browser and origin. Browser storage can be cleared or blocked, especially for downloaded HTML. Install requirements once before offline desktop use. The hosted edition needs a connection to open.

## Verification

```bash
npm ci
npm test
python -m unittest discover -s tests -v
python evaluate.py
```

The v7 release checks include 119 Node tests and 36 Python tests. These include 30 synthetic date pairs, tests against the assembled HTML, API requests with simulated network failures, concurrent readers and writes, and invalid model replies. The evaluation uses 15 authored, target-specific queries and five deliberately unrelated queries. The bundled run put all 15 target guides first, returned five empty briefs for the unsupported queries and matched 30 citation pairs to saved text. These are reproducible regression checks on this snapshot. They do not estimate performance for unseen users or verify the truth of an external source.

### Agent coverage

The Node suite enforces minimum coverage of 90% of lines and 85% of branches for the four TypeScript agent and scheduling modules. To repeat the focused measurements with Node 24 and Python 3.12, install the optional coverage tool in the development environment.

```bash
npm run build
npm run coverage:agents
python -m pip install coverage
python -m coverage run --branch -m unittest discover -s tests -v
python -m coverage report -m agent_policy.py
```

| Measured scope | Local result |
| --- | --- |
| [23 agent tests](tests/agents.test.ts) and [7 Autopilot tests](tests/autopilot.test.ts) covering agents.ts, agentMemory.ts, agentTools.ts and autopilot.ts | 99.81% lines, 98.00% branches |
| [Python decision policy](agent_policy.py) during the Python suite | 63 of 63 statements and 12 of 12 branches |

The coverage percentages apply only to those modules. [Interface tests](tests/ui.test.ts) run the assembled app in jsdom, including refusal of unexpected network requests in phone mode, cancellation, wake-ups, pause, resume and memory erasure. [Planner tests](tests/test_agent_policy.py) use simulated Ollama responses. These checks measure code paths and behavior on controlled inputs. Model quality, performance on physical phones and accuracy on new opportunities require separate testing.

The [pilot protocol](PILOT.md) is ready for volunteers. No completed user study is claimed.

## Contributing

Reproduce issues with synthetic data and share the shortest example you can. For a guide change, include the original source, audience, cycle and a regression test. Keep external requests restricted to known public sources. Run both suites before submitting a change.

The original code is licensed under [MIT](LICENSE). Third-party code and fonts retain their licenses in the built HTML. External notices, names and marks belong to their respective owners. SourceTrail is independent of the listed employers and programmes.
