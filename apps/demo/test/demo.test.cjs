const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');
const { createHash, randomUUID } = require('node:crypto');
const Redis = require('ioredis');
const { scenarios, simulate } = require('../dist/core');
const { renderPrompt } = require('../dist/guardrails/prompt-registry');
const { screenModelOutput } = require('../dist/guardrails/output-policy');

test('the three scenarios have simulation disclosures and distinct responses', () => {
  const answers = scenarios.map(item => simulate(item.id, 'Offline'));
  assert.equal(new Set(answers.map(item => item.reply)).size, 3);
  assert.ok(answers.every(item => item.reason === 'Offline' && item.provider === 'simulation'));
});

test('worker registry loads and the output policy rejects tracking links', () => {
  assert.match(renderPrompt('demo.folio.system'), /Folio Books/);
  assert.throws(() => screenModelOutput('https://example.org/pixel.gif'));
});

const url = process.env.TEST_REDIS_URL;
test('isolated demo lifecycle with a real BullMQ worker', { skip: !url, timeout: 30000 }, async t => {
  assert.match(url, /^redis:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const redis = new Redis(url);
  const base = 'http://127.0.0.1:13001';
  const children = ['worker', 'api'].map(role => spawn(process.execPath, ['dist/' + role + '.js'], {
    env: { ...process.env, PORT: '13001', NODE_ENV: 'development', REDIS_URL: url, LLM_DAILY_BUDGET: '0' },
    stdio: 'inherit',
  }));
  t.after(() => {
    children.forEach(child => child.kill());
    redis.disconnect();
  });
  const call = (path, cookie = '', data, origin = 'http://localhost:8080') =>
    fetch(base + path, {
      method: data ? 'POST' : 'GET', headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined,
    });
  for (let i = 0; i < 60; i++) {
    if (await fetch(base + '/health').then(r => r.ok).catch(() => false)) break;
    await wait(200);
  }
  assert.equal((await call('/session', '', {}, 'https://untrusted.invalid')).status, 403);
  assert.equal((await call('/session')).status, 401);
  const session = await call('/session', '', {});
  assert.equal(session.status, 200);
  assert.equal(session.headers.get('access-control-allow-origin'), 'http://localhost:8080');
  assert.match(session.headers.get('set-cookie'), /HttpOnly/);
  const cookie = session.headers.get('set-cookie').split(';')[0];
  const other = (await call('/session', '', {})).headers.get('set-cookie').split(';')[0];
  const message = { id: randomUUID(), text: 'I would like a refund.', scenarioId: 'returns' };
  for (const bad of [{ text: ' ' }, { text: 'x'.repeat(601) }, { scenarioId: 'fake' }, { override: true }]) {
    assert.equal((await call('/messages', cookie, { ...message, ...bad })).status, 400);
  }
  const events = await call('/events', cookie);
  assert.match(events.headers.get('content-type'), /text\/event-stream/);
  const reader = events.body.getReader();
  const queued = await call('/messages', cookie, message);
  assert.equal(queued.status, 202);
  assert.equal((await queued.json()).messages[0].status, 'queued');
  let received = '';
  while (!received.includes('"status":"done"')) {
    const { value, done } = await reader.read();
    assert.equal(done, false);
    received += new TextDecoder().decode(value);
  }
  await reader.cancel();
  const replay = await (await call('/messages', cookie, message)).json();
  assert.equal(replay.messages.length, 1);
  assert.equal(replay.messages[0].provider, 'simulation');
  assert.equal(replay.remaining, 11);
  assert.equal((await (await call('/session', other)).json()).messages.length, 0);
  const reset = await call('/reset', cookie, {});
  assert.equal((await reset.json()).messages.length, 0);
  assert.equal((await call('/session', cookie)).status, 401);
  const sid = createHash('sha256').update(other.split('=')[1]).digest('hex');
  const key = 'folio:session:' + sid;
  assert.ok((await redis.ttl(key)) > 1700);
  await redis.set('folio:rate:send:' + sid, '6', 'EX', 60);
  assert.equal((await call('/messages', other, message)).status, 429);
  await redis.pexpire(key, 10);
  await wait(50);
  assert.equal((await call('/session', other)).status, 401);
});
