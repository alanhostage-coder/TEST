# Siloy Handshake (standalone project)

Introduction book and call diary as its own HubSpot project on platform 2026.09, kept separate from Siloy Licence, Time and Notes. Target: Siloy UKI Apps developer test account 149783010, with synthetic data only.

## Deploy from your machine
```
npm i -g @hubspot/cli@latest
hs account auth            # pick 149783010
node test.js
hs project upload          # first run creates the project "siloy-handshake"
```
Then: Settings → Objects → Contacts (and Companies/Deals) → Record customisation → add the **Siloy Handshake** card to the Siloy Apps tab.

## Deploy from GitHub
Push this folder to the repo's `main` branch. Add one repository secret, `HUBSPOT_PERSONAL_ACCESS_KEY` (from HubSpot: Settings → Integrations → Private apps / Personal access key for 149783010). Every push to `main` then runs the tests and uploads.

## Confirm on the first `hs project dev`
- **Scopes.** `crm.objects.contacts.read/write` and `crm.objects.owners.read` are in `src/app/app-hsmeta.json`. If the build asks for separate task scopes, add them with the scope picker.
- **Function wiring.** Check that `PRIVATE_APP_ACCESS_TOKEN` and `hubspot.serverless('siloy_handshake_service', …)` match what the CLI scaffold for 2026.09 generates.
- **Contact search.** It runs with the app's access, not the user's. Keep the app on synthetic data until the backend checks each user's access.

## Rollback
Remove the card from record customisation, or delete the project. Tasks it already created stay in the CRM.
