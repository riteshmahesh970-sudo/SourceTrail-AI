# Checkout and reminders in SourceTrail V9

## Using a phone

1. **Travel** saves your route, date and optional departure time. For rail or bus, open IRCTC or redBus, buy your ticket there and return to **I booked it** to store a reference. This is your own record. Check the operator for current status. A Google Flights search includes the selected route and date. Saved references stay in your assistant data.
2. **Pay a bill** asks for the description, merchant name, verified UPI ID, amount and due date. Confirm with the biller that a transfer to that ID will be credited to your bill. Some billers require their own payment page or account information. Choose **Review payment**, then **Save bill** for later or **Open UPI app** to review and authorize a request.
3. A payment attempt is saved before opening another app. Its reference is local. An Android success, cancel or failure reply is only a hint. A browser may receive no response. Verify the debit at your bank and the credit with your biller before choosing **I verified payment**. This creates an expense once and optionally schedules the next monthly reminder. **Bank confirmed no debit** reopens an attempt only on your instruction. If the outcome is unclear, check with the provider before doing anything else. The app never asks for a PIN, card number or OTP. Personal UPI AutoPay mandates are outside this app.
4. In the Android preview, select **Automation → Enable alerts**, allow notifications and check the status. If you were sent to Settings and alerts remain off, enable them again. Use **Test notification**. The app computes the next alert, rechecks on boot and clock changes, and requests periodic recovery every 30 minutes. Android controls the timing. Alerts delayed by up to a day can be combined into a catch-up. A notification has a 15-minute snooze action. Only the latest snooze is scheduled. A force stop can interrupt this until you reopen the app.
5. Choose **Choose agenda file** for an optional plain text agenda. Select a private location in the Android picker. It writes today’s unfinished task titles, times, trip reminders and counts for follow-ups, stock and bills. Later checks update the same document when the contents change. A synced storage location may upload it. **Stop file updates** and **Disable alerts** stop future updates. The existing document remains. Moving or deleting it can require selecting a new file.

V9 installs separately from earlier V8 previews. Export **Goals & memory → Export assistant data** in the original app. Use **Restore** in the new app before creating new records. Back up and restore **My day** separately in Planner settings. Restore replaces that workspace. Disable alerts in older versions if you choose to switch over to avoid duplicate reminders.

## Optional server checkout

The private website and desktop server include two separate integrations. They are **off by default**. The downloadable HTML and APK never contain a merchant secret and cannot issue server orders. The API does not provide personal bank account access, bill lookup, rail or bus ticket issuance, or universal checkout. Neither the agenda service nor the scheduler calls checkout.

Use only accounts you are authorized to operate. Provider approval, fees, IP restrictions and funded balances may apply. First test in the provider's test environment using synthetic data. Keep all tokens and keys on the server. Avoid posting them in chat, entering them in the assistant or committing them to a repository.

### Configure on your own host

- Start the desktop app with Node 24 available and the relevant environment variables already set. The bundled service uses Node's SQLite implementation. The checkout file is stored next to your board cache with a `.checkout.sqlite3` suffix. Keep this host on loopback and restrict access to your login. Checkout assumes one trusted local owner.
- For a private hosted Worker, provision a D1 binding called `DB` and apply the migration in `drizzle/0000_checkouts.sql` once. Use the platform's protected environment settings. Bind `ST_CHECKOUT_OWNER` to the trusted site-specific signed-in ID. The Worker rejects unauthorized requests, cross-origin writes and absent identity. Only deploy behind a platform that supplies authenticated headers and strips client-supplied identity. Local previews have no checkout credentials.
- Keep the journal private, backed up and consistent. Clearing browser data does not clear server history. Never reset the journal to bypass a blocked action. Desktop and hosted journals are independent. Use only one deployment for a real financial account.

### Duffel

Set `ST_DUFFEL_TOKEN` to an authorized provider token. Use test mode first. In Travel, enter the origin and destination airport codes such as BLR and BOM, a future travel date and search for a fare. The implementation supports a single adult, nonstop economy, one-way flights between selected Indian airports and offers without required passenger identity documents. Enter the passenger's real details only for a real authorized booking. Review the refreshed fare, baggage, carrier, names, contact details and terms.

The integration submits an instant order using the configured Duffel balance. Check activity before repeating any action. A reservation reference and an issued electronic ticket are distinct outcomes. For live reservations you can copy the itinerary to the local trip list. That copy is a snapshot. Recheck changes and cancellation status with the airline. Handle changes, refunds and cancellations with your provider.

References include [flight setup](https://duffel.com/docs/guides/getting-started-with-flights), [offers](https://duffel.com/docs/api/v2/offers), [orders](https://duffel.com/docs/api/v2/orders) and [passenger notices](https://help.duffel.com/hc/en-gb/articles/360021056640).

### RazorpayX

This is a business vendor transfer to a saved VPA. Only use it for vendors that accept such transfers. It cannot verify that a consumer utility account was credited.

| Server setting | Meaning |
| --- | --- |
| `ST_RZP_KEY_ID` and `ST_RZP_SECRET` | Paired credentials for the same payout account and environment |
| `ST_RZP_ACCOUNT` | RazorpayX source account number |
| `ST_RZP_PAYEES` | JSON list of allowed saved fund accounts, for example `[{"id":"fa_example01","name":"Example supplier"}]` |
| `ST_RZP_MAX_PAISE` | Positive whole-number limit per payout, defaults to 100000 paise (₹1,000) |

Use an eligible account on a host with a provider-allowlisted outbound IP. A hosted Worker may not have an eligible fixed outbound IP. Choose the approved vendor in **Pay a bill**, provide a unique invoice reference and an amount, then review the provider's current active VPA. Confirm only after checking any provider fees. **Check provider status** reads the latest payout state, including a reversal when reported.

References include [UPI payout fields](https://razorpay.com/docs/api/x/payouts/create/vpa), [network and idempotency requirements](https://razorpay.com/docs/api/x/payouts), [test mode](https://razorpay.com/docs/x/dashboard/test-mode) and [personal UPI response checks](https://developers.google.com/pay/india/api/android/in-app-payments).

### Review, spend and recover

Test keys use the test environment. Live keys remain disabled without the separate exact setting `ST_LIVE_CHECKOUT=I_APPROVE_LIVE_MODE`. This is shared by both direct providers. Configure only the provider you intend to enable. Only set live mode after account approval, testing, fees, applicable terms and operational safeguards are reviewed. Every order requires a fresh, explicit final confirmation. There are no scheduled purchases or automatic retries.

The server stores a short-lived review binding for up to two minutes of validity. It checks the current offer or payee before atomically claiming that review. It blocks repeated submissions of a vendor invoice or the same passenger on that route and day in the same environment and journal. That block also applies after failures. A changed invoice, different passenger spelling, second device using a different journal or manual transfer outside the app may defeat duplicate detection.

The journal retains review records, derived fingerprints, provider references, itinerary and fare details or vendor name, VPA, invoice and amount, and the latest checked status. Full passenger names, birth dates and contact details pass through the server during review and confirmation. They are excluded from the journal. Submitted orders send the required fields to the provider. Pending, unknown or interrupted attempts need a provider check. An unknown outcome without a provider ID must be reconciled manually using the activity reference. The app never treats a timeout as proof of failure.

Android references include [alarms](https://developer.android.com/develop/background-work/services/alarms), [scheduled jobs](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [stopped apps](https://developer.android.com/about/versions/15/behavior-changes-all) and [document permissions](https://developer.android.com/training/data-storage/shared/documents-files).
