# SourceTrail V9

**Pick a local model, give your personal agent a goal and review its work on your phone.**

![A mountain skyline at dusk](skyline.webp)

[Choose a model](#choose-a-model-on-your-phone) · [Personal agent](#give-the-agent-a-goal) · [Try Studio](#from-an-idea-to-a-working-app) · [Android](#android-preview) · [Desktop](#desktop-and-source-build) · [Daily planner](DAILY.md) · [Opportunities](OPPORTUNITIES.md) · [Verification](#verification)

## Choose a model on your phone

Open **Assistant → Models**. New users can finish setup, skip it or choose a model on the last setup screen. The web version supports direct links at `/#models` and `/#agent`.

| Choice | Download | Best starting point |
| --- | ---: | --- |
| Built-in tools | None | Commands, calculations and scheduling without generative AI |
| [SmolLM2 135M Instruct](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF) | 106 MB | First trial on a phone, short questions and drafts |
| [Qwen2.5 0.5B Instruct](https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF) | 398 MB | Try a larger model if the device has enough spare memory |
| Desktop Ollama | Separate install | Optional local model on a computer running the desktop server |

1. Tap **Get SmolLM2** or **Get Qwen**. A browser opens the matching Q4_K_M GGUF on Hugging Face. Only this initial download requires access to the model host. Keep the original file.
2. Return to the same SourceTrail app, tap **Import file** beside the model and select the download. The importer checks size, the GGUF header and a pinned SHA-256 digest. Other quantizations and renamed substitutes with different bytes are rejected.
3. Tap **Test model**, then **Open agent**. **Use** switches to another installed model. **Use tools only** stops using a language model. **Remove** deletes the app's copy. Delete the original download separately if you no longer want it.
4. Models are stored in the app’s private browser file system or IndexedDB where possible. If storage is unavailable the model can be used for this session. Switching between the APK, website and offline file requires a separate import. If storage was cleared, reimport the file. A file can be transferred from another device without downloading inside the app.

The model files are optional and distributed separately under their own terms. The APK and HTML embed a single-thread CPU WebAssembly runtime. No PC, API key or GPU is needed for these two models. The first answer can take time. RAM usage exceeds the file size. Use a recent Android System WebView or browser with WebAssembly, workers and blob support. The model is unloaded after each run. A large model may fail on a low-memory device. Try the smaller file or built-in tools. The hosted page needs a connection to open.

## Give the agent a goal

Open **Assistant → Personal agent → Tools** to choose which of nine tools can read your records or prepare work. The optional personal note is stored unencrypted on this device. Use **Forget note** to erase it. Chat history stays in the current session, with up to two recent exchanges used for follow-up questions. **Clear session** removes the conversation. Do not enter passwords or payment secrets.

| Mode | Example to type | Outcome |
| --- | --- | --- |
| Auto | What should I do about my stock and customer follow-ups? | Looks up saved items, finds due work and proposes free slots when needed. |
| Auto | Build a shop inventory app called Mango Market | Produces a downloadable Node.js and SQLite starter project. |
| Complete a goal | Write a short invitation for a community park cleanup | Outlines the request, prepares a deliverable, reviews it and may revise it once. Use **Save result** to export the text. |
| Chat | Explain how an electric motor works | Answers using the selected model with all tools off. |
| Make a plan | Get ready for a two-day family trip | A model suggests tasks and the planner checks for available time. Without a model, list tasks explicitly. |

**Try it with no download.** Enter `Plan tomorrow: call the supplier; prepare orders; check delivery dates`. Tap **Run agent**, review the times, uncheck anything you want to skip and tap **Add to My day**. To add a typed list automatically, enable the one-run checkbox before starting. Only an explicit list beginning with “Plan today” or “Plan tomorrow” and a colon, with items separated by semicolons, qualifies. A fresh opt-in is required after changes. Model-generated tasks always require review.

### What can run autonomously

- Auto infers a route from the goal. A model can prioritize multiple reads or choose up to two relevant reads for an unfamiliar goal. Tool results can trigger a scheduling step. Direct Auto commands show the original tool results without asking a model to rewrite amounts, dates or calculations. Use Complete a goal for a generated analysis. Limits are seven tool runs, five suggested tasks and five minutes per run. Tap **Stop** to interrupt. Keep the app open. Background reminders run separately.
- **Complete a goal** and **Chat** require a model. The former can use relevant enabled records for a text deliverable. A second pass by the same model can miss errors. Check outputs and dates yourself. Small models can misinterpret instructions or invent details. Compare answers with the displayed tool results.
- The nine tools are the daily planner, budget, stock and follow-ups, bills and travel, bundled opportunity search, calculator, starter app builder, message drafts and scheduling. The calculator accepts one expression with four basic operators on non-negative numbers. The index is a snapshot. The assistant has no unrestricted web, shell or phone access.
- Generated text never authorizes a message, payment, purchase, command or device action. Review a draft in **Messages** before handing it off. Always check what an external app will do. A suggested plan does not activate Android alarms unless you separately enable notifications.
- In **Opportunities**, manual team reviews can use a selected device model for bounded choices. Automatic reviews keep their own local policy. Studio's advanced code editing and schema collaboration still use the optional desktop model.


## Set up your phone

1. Install the Android preview or open the standalone HTML file. Open **Assistant → Setup & apps** to repeat setup. Existing records stay in place. New users can skip the whole flow.
2. Choose a name and a voice language. For Android alerts, choose a time, tap **Enable alerts** and allow notifications. Use **Test alert** to check delivery. Camera permission is optional for the flashlight.
3. Choose an optional address for **Email my plan**. Android's Google account picker supplies the recipient address only. A browser lets you enter one. Use **Forget address** to remove it. SourceTrail never requests your inbox password or a bank PIN.
4. On Android, pick a compatible email, WhatsApp, calendar or UPI app, or keep the Android default. **Refresh apps** updates the list after an installation. App detection cannot verify the account signed in there.
5. Select **Review setup → Start using SourceTrail**. Try planning a task, then use **Email my plan** to review a draft or **Review in calendar** to open one scheduled task for editing. Only non-conflicting scheduled tasks are included. A long draft gives the number of remaining tasks.

The browser and desktop offer **Check services**. It checks host configuration without contacting a messaging, flight or payment provider. A desktop with an AI model configured also queries its local model list. A configured provider can still reject a request. **Off** means no service was enabled for this session. **Check failed** means the host could not be checked.

## Bills and travel

Keep track of unpaid bills, pending UPI attempts, recurring reminders, trip departures and booking references. Android can recover delayed alerts and update a daily agenda file while the screen is closed. A configured host can submit supported flight orders and approved business payouts after final review. [Phone instructions, provider setup and restrictions](CHECKOUT.md) cover both workflows.

## Start here

Open **SourceTrail-V9.html** in a current browser that runs JavaScript. The offline file includes the interface, fonts, data and project builder. No account or AI model is needed. The hosted preview needs a connection to load. The APK and desktop versions have extra capabilities.

| Goal | Open | What happens |
| --- | --- | --- |
| Organize a busy day | My day | Turn text into tasks, review conflicts, schedule routines and export calendar entries. |
| Follow up with customers | Assistant → Business | Track low stock and follow-up dates. Review a draft before contacting anyone. |
| Manage a budget | Assistant → Money | Log income and spending in INR and compare monthly totals using integer paise. |
| Keep a daily focus | Assistant → Goals & memory | Set goals, a preferred name and voice language. Review the briefing on this device. |
| Build a website or app | Studio | Generate an editable browser app or a complete local Node.js project with a SQLite database. |
| Research opportunities | Opportunities | Search the bundled index, check notice evidence and run the V7 research team. |
| Plan an external action | Email & WhatsApp, Travel or Pay a bill | Review the details and continue in a compatible messaging, travel or payment app. |

The main Assistant shortcut routes common requests using local rules. Try “Build a blue inventory manager called North Supply” or “Book a train from Bengaluru to Mysuru tomorrow”. Review recognized details. Selected Hindi and Kannada keywords are supported alongside English. Voice dictation and read-aloud depend on the browser, OS, language packs and speech provider. A speech service can process audio externally. Use typing for offline work.

## From an idea to a working app

1. Go to **Studio → Inventory → Build project**. Try adding a product in **Preview**. This form shows the design using temporary records.
2. Ask for “Add a supplier phone field” or edit **Customize fields & design**. Choose 1–8 unique fields, 2–6 stages and a theme. Rebuilding replaces unsaved source edits and preview rows.
3. Open **Agents** to see handoffs. The deterministic planner produces one contract. The database, backend, frontend, coding and QA steps use it to write files and check their connections.
4. In **Code**, select a file. Edit it directly or request `replace North Supply => West Supply`. Review proposed edits before applying them. The preview uses the brief and never executes your edited files.
5. **Save project** keeps one project on this device. **HTML app** downloads an independent browser app. **Full project** gives you a ZIP with a responsive HTML/CSS/JS client, JSON API, input validation, SQL schema, integration test and instructions.

For the full version, extract the ZIP and run these commands inside `my-app` using Node.js 24.

```sh
npm test
npm start
```

The V9 release ZIP also includes a ready-made export in `examples/North-Supply`. Run the same commands in that folder to try the sample directly.

Open [the generated app](http://127.0.0.1:8787). No npm packages are needed for this exported project. It supports adding, searching, editing and deleting records. The server stores them in `workspace.sqlite`. A standalone HTML export has separate browser storage. Changing fields in a rebuild may require a fresh database or a migration.

Seven workflows cover bookings, inventory, portfolio enquiries, orders, events, expenses and tasks. The browser runs static contract checks. Run the tests in your export after edits. These are single-user, local apps. Anyone with access to the local endpoint can change records. Keep them on loopback. Public or sensitive use needs access controls, data handling review, backups and appropriate deployment work. Review generated and edited code before running it.

### Optional local AI collaboration

Start the desktop app with `python server.py --ollama MODEL_NAME` using a locally installed model that supports structured JSON at 127.0.0.1 on port 11434.

- **Plan with local agents** sends only the project brief to a data designer. An interface designer receives the validated fields. A reviewer checks both against the brief and may request one revision from an integrator. These are separate role prompts using the same model. Review the result before selecting **Build from plan**.
- **Suggest edit** can use the model to propose a complete replacement for one selected file. The request includes that file and your instruction. Keep secrets out of source and prompts.
- The model has no shell, deployment or messaging tools. A failed or malformed proposal leaves the current project in place. **Build project** and literal replacement remain available without a model.

## Messages, travel and payments

On the web and Android, review a draft and tap **Open Email** or **Open WhatsApp**. Check the recipient and tap Send in the external app. Opening a WhatsApp link shares the number and message with WhatsApp. Draft text and route details may appear in link history.

The desktop offers direct sending for a configured account. Set the following environment variables on the host before launch. Keep credentials out of the repository, frontend and exports.

| Channel | Configuration |
| --- | --- |
| SMTP over TLS on port 465 | `ST_SMTP_HOST`, `ST_SMTP_USER` (sender email), `ST_SMTP_PASSWORD` |
| WhatsApp Business Cloud API | `ST_WA_PHONE_ID`, `ST_WA_TOKEN` and optionally `ST_WA_VERSION` (default `v27.0`) |

Use only authorized accounts and recipients who expect your message. Direct WhatsApp sends use a free-form text request. The provider may require a different message type, apply eligibility rules or charge fees. Check the version for your account. A review creates an in-memory reference valid for 120 seconds. Confirmation consumes it before the network request. Provider acceptance does not prove delivery. Check an uncertain result before trying again.

Travel keeps local itineraries and references. Use IRCTC or redBus for train and bus checkout. Google Flights opens a route search. Pay a bill can schedule a monthly reminder and open a reviewed request in a compatible UPI app. Confirm there, verify the result with your bank and the biller, then record the expense. No payment is triggered by a reminder.

**Optional direct checkout** supports selected Indian one-way flights through Duffel and UPI vendor payouts through RazorpayX on a configured server. No credentials are bundled. The private site starts with these options disabled. Each action requires an explicit confirmation. See [the checkout guide](CHECKOUT.md) before configuring any provider.

## Android preview

The included **SourceTrail-V9.apk** targets Android 9 or newer with a current Android System WebView. This is a test-signed build with a separate app ID so earlier V8 previews can remain installed. Restore your exported planner and assistant data separately. Its one-time signing key was discarded. Back up your data before uninstalling or moving to a different build.

- **Device controls** launches the camera, calendar, calculator, clock, timer, maps or selected settings screens when available. The flashlight uses camera permission. The app cannot drive arbitrary third-party screens.
- **Automation → Enable alerts** schedules a daily briefing plus alerts ten minutes before timed appointments and deadlines. Granting notifications starts the chosen schedule. If Android opens Settings, check the status on return and enable again if it remains off. The schedule is recalculated on boot and clock changes. The web page alone cannot provide these background alerts.
- Alerts are best effort. Battery restrictions, a force stop and delayed alarms can cause missed reminders. Keep critical alarms in the system clock. Messages, tickets and payments are never triggered by a timer.
- The APK has no Internet permission. External apps, speech services and provider links can use their own connections. While alerts are enabled a copy of task details, bill review dates, trip times, low-stock count, optional agenda text and follow-up dates is stored in app preferences. Disable alerts to clear it. Notification text may appear on the lock screen.

To rebuild, run the web build below, set `ANDROID_HOME` to an SDK with platform 35 and build-tools 35.0.0, then use `bash android/build.sh` with JDK 17, zip, unzip and Python 3. For repeatable upgrades supply your own signing keystore and matching `ST_KEYSTORE` and `ST_SIGN_PASSWORD` environment variables. Never commit a key or signing password.

## Desktop and source build

The release ZIP includes a prebuilt desktop template and Opportunities runner. On Windows with Python 3.12, extract the ZIP and run **Start-SourceTrail.cmd**. First launch installs Python dependencies. For a source build use Node.js 24 and Python 3.12 in a virtual environment.

```sh
npm ci
npm run build
python -m pip install -r requirements.txt
python server.py
```

The [desktop host](http://127.0.0.1:8736) binds only to loopback. Use `--db PATH` to override the board cache under `~/SourceTrail-V8`. For a single offline opportunity review run `node dist/autopilot.cjs "ISRO" --once`. See the [research guide](OPPORTUNITIES.md) for schedule options and optional network refreshes.

### Data and privacy

V9 reads existing V8 browser data on the same origin. Optional server checkout has a separate journal described in [the privacy notes](CHECKOUT.md). Your records are unencrypted and local to each browser origin, offline file or app installation. There is no automatic sync. Some file viewers block storage or scripts. Use **Export assistant data** for assistant records, **Planner settings → Back up** for Daily, and Studio downloads for code. The agenda address and preferred Android app choices are separate from backups. Clear them in setup or with **Goals & memory → Clear records**. This leaves planner records, notification schedules and system permissions intact. Disable alerts separately in Automation. Keep exported files private. Clearing one area leaves the other workspaces intact. Use test data first.

## Verification

```sh
npm test
npm run test:daily
python -m unittest discover -s tests -v
python evaluate.py
```

The suite includes separate checks for first-run setup, opted-out permissions, account removal, stale default apps, calendar handoff and blocked storage. The focused Daily checks repeat a subset. Tests include all seven generated projects in temporary directories, a generated frontend talking to its real local API, message cancellation and one-use confirmation, planning handoffs, correction and rejection of malformed proposals. The release also exercises duplicate claims, changed offers, UPI callback handling, SQLite records and the server bridge. Duffel, RazorpayX, SMTP, WhatsApp and Ollama responses were simulated. No live provider account is required. The optional model checks below use real local model files.

After the web build you can run these additional checks on Node 24 with the two exact model files from **Models**. The tests run CPU inference, a constrained tool choice, cancellation, and import and chat in the packaged Android HTML using a simulated DOM and worker bridge. The optional goal check runs a full draft and review. These checks are separate from CI and do not measure quality, Android WebView compatibility or handset speed.

```sh
npm run test:model -- smol /path/to/SmolLM2-135M-Instruct-Q4_K_M.gguf --goal
npm run test:model -- qwen /path/to/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf
```

The Android build passed signature and alignment checks. The JVM schedule checks cover recurrence, overnight notifications, time zone changes, snooze, missed alerts, agenda generation and UPI reply parsing. To repeat them with JDK 17, set `JSON_JAR` to a local copy of org.json 20240303.

```sh
mkdir -p dist/schedule-tests
javac -cp "$JSON_JAR" -d dist/schedule-tests android/src/ai/sourcetrail/v8/Schedule.java android/src/ai/sourcetrail/v8/PaymentReply.java android/tests/ScheduleTest.java
java -cp "dist/schedule-tests:$JSON_JAR" ai.sourcetrail.v8.ScheduleTest
```

### Automated checks and delivery

[GitHub Actions](.github/workflows/check.yml) runs on pushes and pull requests. It installs the locked Node dependencies, builds the app, checks TypeScript and coverage, runs the Python tests and evaluates the bundled opportunity examples.

For a signed Android preview and the offline downloads, run the release checks locally. The script builds two clean copies of the same commit, in UTC and Asia/Kolkata. It runs the web, Python and Android tests, verifies the signed APK and its embedded interface, and checks a sample project and the desktop server in the extracted ZIP. It also verifies the download, origin checks and disabled transactions in the release Worker.

Use Linux with Node 24, Python 3.12 and the packages in requirements.txt, JDK 17 and the Android tools above. Use a trusted checkout only. The local runner executes scripts directly on the host.

```sh
export ST_PYTHON="$(command -v python)"
export ST_RUNS="$(mktemp -d)/checks"
bash ci/retest.sh
```

Both clean builds must use the same commit, match every APK payload entry and standalone HTML, and pass checksum verification. The second build in `$ST_RUNS/verified` includes the signed APK, ZIP, offline HTML, release Worker, revision and SHA-256 checksums. Signing certificates differ between temporary builds. Only the generated META-INF/PREVIEW.RSA signature is excluded from the APK entry comparison. Each APK signature is independently verified. The Worker serves the Android preview at `/download/SourceTrail-V9.apk` and its digest at `/download/manifest.json`. Keep the deployment owner-private. Deploy only that verified Worker through the host's authenticated deployment process. No deployment credentials are in the source.

Physical Android testing, provider delivery and a user study remain outstanding. The evaluation script covers the bundled Opportunities examples only. It cannot measure general-purpose accuracy or real-world booking success.

SourceTrail code is released under the [MIT license](LICENSE). Bundled fonts and libraries retain their own license notices.
