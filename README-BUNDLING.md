# Function bundling (v0.4.1)

HubSpot runs each app function as a single file, so `require('./lib/…')` failed at runtime
("Cannot find module './lib/hubspot.cjs'"), which broke Live Triage.

- Edit function entry points in `functions-src/` and shared code in `src/app/functions/lib/`.
- Run `bash scripts-bundle.sh` to regenerate the self-contained files in `src/app/functions/`.
- The ship workflow rebuilds, fails if the committed bundles are stale, and loads each one in isolation.
- Deploy target stays fixed to portal 149783010.
