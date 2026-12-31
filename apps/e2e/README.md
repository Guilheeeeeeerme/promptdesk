# Browser checks

Use Node.js 22+ with regular Chrome installed. Each test uses a disposable browser context. No personal Chrome profile, accounts or API keys are needed.

```sh
cd apps/e2e
npm ci
npm run typecheck
npm test
```

By default, start the demo web server at http://localhost:8080/demo.html and the API at http://localhost:3000 with a worker and an isolated local Redis before running the tests. The local fault test intercepts a submission, disconnects the event stream, checks polling and advances the browser clock. The clock test only covers the client timeout.

For CI with Playwright's bundled Chromium, run `npx playwright install --with-deps chromium` and set `PD_CHROMIUM=1`.

## Release check

Run only on a release you own. The live suite starts anonymous sessions and submits three fictional customer requests, one per viewport. Each request can use one Gemini generation. Automatic retries are disabled.

```sh
PD_LIVE=1 PD_CAPTURE=1 npm test
```

Set `PD_REQUIRE_GEMINI=1` to fail on simulated responses. Without that option the report identifies the observed provider for each case. The stream must deliver a completed reply even if the UI can recover through polling. The desktop run also opens an independent browser context to check that history is private. The rate-limit UI check intercepts a request in the browser without consuming the real quota.

With `PD_CAPTURE=1`, local screenshots go to the ignored test output. Live captures update `docs/screenshots`. Review all images before publishing. No trace or video is kept. To limit a run to a single device, use `npm test -- --project=desktop`, `tablet` or `mobile`.
