#!/usr/bin/env bash
# Run on the operator's workstation from a checked-out release.
set -euo pipefail
: "${PROMPTDESK_HOST:?set the SSH destination}"
sha=$(git rev-parse HEAD)
repo=Guilheeeeeeerme/promptdesk
[[ $(gh api "repos/$repo/commits/main" --jq .sha) == "$sha" ]] || { echo 'Expected main HEAD'; exit 1; }
[[ $(gh run list -R "$repo" -w public-demo.yml -b main --commit "$sha" -L 1 --json conclusion --jq '.[0].conclusion') == success ]] || { echo 'Wait for successful main CI'; exit 1; }
dir=/opt/promptdesk/releases/$sha
git archive "$sha" | ssh "$PROMPTDESK_HOST" "set -e; mkdir '$dir'; cd '$dir'; tar xf -; bash deploy/demo/release.sh"
curl -fsS --retry 3 https://promptdesk-api.gflab.dev/health
for domain in promptdesk promptdesk-support; do
  curl -fsS --retry 3 "https://$domain.gflab.dev/" | grep -q 'PromptDesk'
done
