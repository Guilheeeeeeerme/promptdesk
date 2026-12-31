# Operating the public demo

Live hosts: `https://promptdesk.gflab.dev`, `https://promptdesk-support.gflab.dev`, `https://promptdesk-api.gflab.dev`. Health check: GET `https://promptdesk-api.gflab.dev/health`. GET `/` on the API returns 403 without an allowed Origin. Edge is Caddy. Promotion stays in this repository via `deploy/demo/promote.sh`.

The production target is a single Hostinger VPS with Docker Compose and a shared Caddy edge. The public runtime uses no PostgreSQL credentials. Never expose the legacy seed login, management API or queue ports. Keep the existing private core and chat schemas separate.

## Bootstrap

1. Use Linux with Docker Compose, systemd credentials and a Caddy edge on the external network named in [Compose](../deploy/compose.prod.yml). Adjust that network for a new host. Create /opt/promptdesk/releases and /etc/promptdesk with restricted permissions.
2. On the host, pipe a dedicated free-tier API key from a secure source into `systemd-creds encrypt --name=gemini - /etc/promptdesk/gemini.cred`. Install [the unit](../deploy/demo/promptdesk-key.service) under /etc/systemd/system and enable it with `systemctl enable --now promptdesk-key.service`. Only the worker mounts the runtime file. On rotation restart the unit, recreate the worker to refresh the bind mount and verify a draft. Reissue the key after loss of the host.
3. Point the three public names at the edge. Install the [site blocks](../deploy/demo/sites.caddy) once after the first healthy release. Save the previous configuration, validate the combined file and reload the running edge. Keep the admin listener disabled. Recheck other virtual hosts after any edge change.

## Promote a release

The Public demo workflow tests each main revision with Redis, checks types, lints and builds the product. Promotion is operator-triggered. No production SSH key is stored in Actions. With Git, gh, SSH and Bash, check out the approved main commit, set PROMPTDESK_HOST to the SSH target and run `bash deploy/demo/promote.sh` once per new revision. It checks GitHub status and streams the tracked tree. The host serializes builds, tags both images with the Git SHA and updates /opt/promptdesk/current after Compose health checks. For an interrupted transfer inspect the incomplete directory before retrying. Never overwrite a good release. An existing complete release can be rebuilt from its directory with `bash deploy/demo/release.sh`. After promotion, confirm the three hosts above and that sibling Caddy sites stay reachable.

Run [the browser checks](../apps/e2e/README.md) from the workstation. Treat simulated output as a failed live-inference check. Use fictional inputs only. The release can briefly interrupt streams. EventSource reconnects and the UI polls during outages.

## Inspect and recover

From /opt/promptdesk/current on the host, run:

```sh
export RELEASE=$(basename "$(pwd -P)")
docker compose -f deploy/compose.prod.yml ps
docker compose -f deploy/compose.prod.yml logs --since 15m worker promptdesk-api
docker compose -f deploy/compose.prod.yml exec -T redis redis-cli GET folio:rate:daily
docker stats --no-stream
```

Health requires a recent worker heartbeat in Redis. Inspect HTTP status, queueMs, inference latency, token usage and provider labels. A quota error pauses live generation for two minutes. Do not reset counters to bypass the budget. Review free-tier usage in AI Studio.

For rollback, enter the previous known-good releases/SHA directory and run `bash deploy/demo/release.sh rollback`. This reuses retained images and the existing Redis volume. Check health, HTTPS and a browser session again. For a first-release withdrawal remove just the three site blocks, validate and reload, then stop only the promptdesk Compose project. Never restore an entire shared proxy file over later edits. Keep the previous revision and its images until verification is complete.

The catalog and policy text are recoverable from Git. Redis AOF supports restart recovery. Session keys expire after 30 minutes, but AOF bytes can remain until compaction. Do not export visitor history or treat it as a durable customer archive. No demo database migration or seed runs at deploy time. Recreate empty Redis only after accepting loss of temporary sessions and accounting for quota counters.
