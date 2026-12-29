<div align="center">

# SourceTrail AI

**Find internships and scholarships. Check the evidence. Keep track of what changed.**

[![Checks](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/actions/workflows/check.yml/badge.svg)](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/actions/workflows/check.yml)
![Version](https://img.shields.io/badge/version-6.0.0-ffbd75)
![Python](https://img.shields.io/badge/Python-3.12-17515b)
![React](https://img.shields.io/badge/React-19-17515b)
![License](https://img.shields.io/badge/code-MIT-64af9a)

[Phone download](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/releases/latest/download/SourceTrail-Mobile-v6.html) · [Desktop bundle](https://github.com/riteshmahesh970-sudo/SourceTrail-AI/releases/latest/download/SourceTrail-AI-v6.zip) · [How the checks work](#how-the-checks-work) · [Pilot plan](PILOT.md)

![An illuminated mountain ridge beneath the night sky](skyline.webp)

</div>

A class group shares a scholarship extension. The PDF lists three dates. **Which deadline is yours?** SourceTrail can put the two notices side by side, separate the application deadline from verification dates, and show the excerpts behind each finding.

## Try it in a minute

1. Download the phone HTML and open it in a current browser with JavaScript enabled. Some Android file managers show a static preview. Choose **Open with** and select a browser.
2. Choose **Check notices → Try revised scholarship dates**. Inspect the two linked notices. This is a historical example.
3. In **Discover**, search for **AI internships**. Compare two options. Open the original posting and confirm the location, date, pay and eligibility.
4. Save one item. Choose a stage, tick a task, and set a reminder. Import the calendar file to use your device’s calendar.

The included index was collected **29 December 2026**. It contains **106 entries from 10 employer boards** and **13 manually curated guides**, including historical material and a fee advisory. Openings may have changed. A guide explains a programme and does not establish an active application window.

## Choose your edition

| Capability | Phone HTML | Hosted Worker | Desktop |
| --- | :---: | :---: | :---: |
| Search the included index, compare up to three, track applications | Yes | Yes | Yes |
| Review pasted notices, TXT, MD and text PDFs locally | Yes | Yes | Yes |
| Check listed profile criteria and simulate a CGPA change | Yes | Yes | Yes |
| Browser research brief with cited sources | Yes | Yes | Yes |
| Refresh selected public sources online | — | Yes | Yes |
| Optional checks every 30 minutes while the tab is active | — | Yes | Yes |
| Python retrieval graph, optional local Ollama ordering, SQLite history | — | — | Yes |

No API key is needed. English, Hindi and Kannada are available for core navigation and controls. The index retains original source languages. A small alias dictionary covers selected multilingual search terms. Notice extraction uses English rules.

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

On Windows Command Prompt activate with `.venv\Scripts\activate.bat`. The desktop app listens on [127.0.0.1:8734](http://127.0.0.1:8734). Use Ctrl+C to stop it. Additional examples follow.

```bash
python server.py --no-browser --port 8735 --db ./personal/boards.sqlite3
python server.py --watch-minutes 30
python pipeline.py "Explore Microsoft India"
```

Use `python server.py --ollama MODEL_NAME` only if you already have a local model served by Ollama on port 11434. The model receives the query and candidate titles and may reorder existing IDs. If unavailable or invalid, local ranking remains available. A running desktop process is required for background board checks. It checks immediately, then on the configured interval of at least 15 minutes. Browser notifications are optional and device dependent.

## How the checks work

| Stage | Implementation | What to inspect |
| --- | --- | --- |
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

On desktop, run a search without additional filters, then select **Research brief** to use the graph. The optional model can only rank. The brief assembles stored evidence. The browser uses keyword matching for saved items, filtered views and web or offline editions. The desktop graph can include partial term matches and labels them. Retrieval quality depends on a small, selected index.

### Source freshness

- The board monitor reads public Greenhouse feeds defined in [boards.json](boards.json). It selects early-career titles heuristically. The included fields are title, employer, location, timestamp and a source link. Senior positions can slip through and relevant roles can be missed.
- A successful fetch can show an item missing. A missing item alone does not prove the role closed. Failed refreshes keep the prior snapshot. The desktop monitor reuses successful checks for two minutes.
- Saving a guide enables page comparisons when the user refreshes. The first successful check establishes a baseline. A changed page or PDF fingerprint is a cue for manual review. Dynamic content can trigger false positives. The programme summary and rules remain editorial.
- To review new seed data run `node --import tsx snapshot.ts` **in a working branch**. It replaces [listings.json](listings.json) after the feeds load. Check changes and update the collection date in [catalog.ts](catalog.ts) before building.

## Privacy and limits

- Pasted text and imported documents stay in the tab. Leaving **Check notices** clears its draft. Review up to four inputs, 64,000 characters per input, 8 MiB per file and 20 pages per PDF. PDFs need extractable text on every page. There is no scan OCR. Use trusted files and keep your browser updated.
- The browser stores profile fields, up to eight recent searches, saved tasks and refresh history locally when storage is available. This storage is unencrypted. **Profile → Delete all local app data** clears the browser’s saved state. Desktop board history is a separate SQLite file under `~/SourceTrail` by default. Exports can contain private text. Keep them private.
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

The release checks include 80 Node tests and 26 Python tests. These include 30 synthetic date pairs, tests against the assembled HTML, API requests with simulated network failures, concurrent readers and writes, and invalid model replies. The evaluation uses 15 authored, target-specific queries and five deliberately unrelated queries. The bundled run put all 15 target guides first, returned five empty briefs for the unsupported queries and matched 30 citation pairs to saved text. These are reproducible regression checks on this snapshot. They do not estimate performance for unseen users or verify the truth of an external source.

The [pilot protocol](PILOT.md) is ready for volunteers. No completed user study is claimed.

## Contributing

Reproduce issues with synthetic data and share the shortest example you can. For a guide change, include the original source, audience, cycle and a regression test. Keep external requests restricted to known public sources. Run both suites before submitting a change.

The original code is licensed under [MIT](LICENSE). Third-party code and fonts retain their licenses in the built HTML. External notices, names and marks belong to their respective owners. SourceTrail is independent of the listed employers and programmes.
