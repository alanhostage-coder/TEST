#!/usr/bin/env bash
# HubSpot deploys each app function as a single file, so shared lib/*.cjs
# requires fail at runtime. Bundle each entrypoint into one self-contained file.
set -euo pipefail
cd "$(dirname "$0")"
for f in ListDeals ReviewAssessment SaveAssessment ScoreDeal TriageQueue; do
  npx --yes esbuild@0.24.0 "functions-src/$f.js" --bundle --platform=node --format=cjs --target=node20 \
    --legal-comments=none --log-level=warning \
    --banner:js="// GENERATED from functions-src/$f.js by scripts-bundle.sh. Edit the source, not this file." \
    --outfile="src/app/functions/$f.js"
done
