# Siloy Handshake

An introduction book and call diary on the **Siloy Apps** tab of contacts, companies and deals in the Siloy UKI Apps developer test account (149783010). Each introduction creates one HubSpot **Call** task, owned by the signed-in user and linked to both contacts.

## Status (7 Dec 2026)
- **Live** in 149783010 as its own project, `siloy-handshake`, on platform 2026.03 with the same static-auth model as Siloy Notes. It doesn't touch Siloy Notes, Time or Licence.
- **Placed** on the Siloy Apps tab for contacts and deals (tabs created for it) and companies (between Siloy Notes and Siloy Time).
- **Live-tested from the card:** create, instant diary update, mark complete, reschedule, "With this contact" filter, and the CRM check that each save makes exactly one task linked to both contacts.

## What the card does
- **Branded header.** Uses the Siloy artwork (`src/app/cards/assets/siloy-handshake-header.svg`, served from this repo's `main` branch).
- **Stats.** Open, due today, overdue and completed.
- **Four-step form.** Introduced by, introducing you to, when (UK date and time, with quick picks), and what was agreed. A plain-English summary shows before saving. On a contact record, "Use this contact" fills either side, and a search with one match selects it automatically.
- **Call diary.** Filters (With this contact, Open, Due or overdue, Completed, All), status tags, mark complete, +1 day, Next Monday, and Open task.

## Deploy
Pushing changes under `siloy-handshake/` to `main` runs `.github/workflows/siloy-handshake-deploy.yml`. It runs the tests, uploads, deploys, installs and verifies scopes in 149783010, using the repo's existing HubSpot key secret.

Local tests: `node test.js && node test-dates.mjs`.

## Before any use beyond the sandbox
- **Signed-in user.** The function uses the platform's user context if it's there, and otherwise the user ID the card sends. A client-supplied ID can be spoofed, so confirm what 2026.03 app functions get, then remove the fallback.
- **Contact search uses the app's access, not the user's.** Keep this to synthetic data until per-user CRM permissions are enforced.
- **No server-side duplicate check.** The save button is locked while a save is running, but there's no idempotency key yet.
- **Diary limit.** It shows the user's first 100 Handshake tasks, with "Load older calls" for more. The "Handshake | " title prefix is how tasks are recognised.

## Rollback
Remove the card from the Siloy Apps tabs (Settings → Objects → Record customisation), or delete the `siloy-handshake` project. Tasks already created stay in the CRM.
