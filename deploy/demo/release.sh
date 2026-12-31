#!/bin/bash
# Run from the extracted revision on the target host.
set -euo pipefail
export RELEASE=${PWD##*/}
[[ $RELEASE =~ ^[0-9a-f]{40}$ ]]
root=/opt/promptdesk
[[ "$PWD" == "$root/releases/$RELEASE" ]]
exec 9>"$root/deploy.lock"
flock -n 9
test -s /run/promptdesk/gemini
compose=(docker compose -p promptdesk -f deploy/compose.prod.yml)
"${compose[@]}" config -q
if [[ ${1:-build} == build ]]; then
  COMPOSE_PARALLEL_LIMIT=1 "${compose[@]}" build promptdesk-api promptdesk-web
fi
if ! "${compose[@]}" up -d --no-build --wait --wait-timeout 100; then
  echo 'Release failed. Check service health and restore the last successful revision.' >&2
  exit 1
fi
ln -sfn "$PWD" "$root/current"
