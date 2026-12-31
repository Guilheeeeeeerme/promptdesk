import Fastify, { FastifyRequest } from 'fastify';
import cookies from '@fastify/cookie';
import cors from '@fastify/cors';
import { randomBytes } from 'node:crypto';
import { ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import { Queue } from 'bullmq';
import { scenarios, simulate } from './core';
import { key, digest, redis, queueName, channel, load as readSession, replace, latest, limited, Session, connection } from './store';
import { neutralizeUntrusted } from './guardrails/untrusted';

const app = Fastify({ ajv: { customOptions: { coerceTypes: false, removeAdditional: false } }, bodyLimit: 4096, requestTimeout: 10_000, logger: false });
const development = process.env.NODE_ENV === 'development';
const origins = ['https://promptdesk.gflab.dev', 'https://promptdesk-support.gflab.dev'];
if (development) origins.push(...[5173, 5174, 8080].map(port => 'http://localhost:' + port));
const cookie = development ? 'folio' : '__Host-folio';
const ttl = 1800;
const capacity = 12;
const queue = new Queue(queueName, { connection: { ...connection, maxRetriesPerRequest: 1 } });
queue.on('error', () => console.error('Queue unavailable'));
const subscriber = redis.duplicate();
subscriber.on('error', () => console.error('Events unavailable'));
const streams = new Map<string, Set<ServerResponse>>();
const state = (session: Session) => ({ ...session, scenarios, remaining: capacity - session.messages.length });
const event = (session: Session) => 'data: ' + JSON.stringify(state(session)) + '\n\n';

// Recover if the server exited between reserving a message and queueing it,
// or the worker exhausted its retries. Redis CAS protects any newer reply.
async function load(sid: string) {
  const session = await readSession(sid);
  const last = session?.messages.at(-1);
  if (session && last && last.status !== 'done' && Date.now() - last.createdAt > 45_000) {
    const rescued = latest(session, { ...simulate(last.scenarioId, 'Live AI timed out.'), status: 'done' });
    return await replace(sid, session, rescued) ? rescued : readSession(sid);
  }
  return session;
}

subscriber.on('message', async (_, sid) => {
  const clients = streams.get(sid);
  if (!clients) return;
  const session = await load(sid).catch(() => null);
  for (const client of clients) {
    if (!session || !client.write(event(session))) client.end();
  }
});

function sessionId(req: FastifyRequest) {
  const value = req.cookies[cookie];
  return value && /^[a-f0-9]{64}$/.test(value) ? digest(value) : '';
}

function ipKey(req: FastifyRequest) {
  // Only the trusted reverse proxy can reach this listener in production.
  const address = development ? req.ip : String(req.headers['x-real-ip'] ?? '');
  return isIP(address) ? digest(address) : '';
}

app.register(cookies);
app.register(cors, { origin: origins, credentials: true, methods: ['POST', 'GET'], allowedHeaders: ['Content-Type'] });
app.addHook('onRequest', async (req, res) => {
  res.header('Cache-Control', 'no-store').header('X-Content-Type-Options', 'nosniff');
  if (req.url === '/health' || req.method === 'OPTIONS') return;
  const ip = ipKey(req);
  if (!ip || !origins.includes(req.headers.origin ?? '')) return res.code(403).send({ error: 'Origin denied.' });
  if (req.method === 'POST' && req.headers['content-type']?.split(';')[0] !== 'application/json') {
    return res.code(415).send({ error: 'Use JSON.' });
  }
  if (await limited('requests:' + ip, 180, 60)) return res.code(429).send({ error: 'Please wait a minute and retry.' });
});
app.addHook('onResponse', async (req, res) => {
  if (req.url !== '/health') console.log(JSON.stringify({
    route: req.routeOptions.url, status: res.statusCode, ms: Math.round(res.elapsedTime),
  }));
});
app.setErrorHandler((err: Error & { statusCode?: number }, _, res) => {
  if (err.statusCode && err.statusCode < 500) return res.code(err.statusCode).send({ error: 'Invalid request.' });
  return res.code(503).send({ error: 'Service temporarily unavailable. Try again shortly.' });
});
app.get('/health', async (_, res) => {
  const healthy = Boolean(await redis.exists('folio:heartbeat'));
  return res.code(healthy ? 200 : 503).send({ ok: healthy });
});

const expired = { error: 'Your session expired. Start a new demo.' };
const empty = { body: { type: 'object', maxProperties: 0 } };
for (const path of ['/session', '/reset']) {
  app.post(path, { schema: empty }, async (req, res) => {
    const sid = sessionId(req);
    if (sid && path === '/session') {
      const existing = await load(sid);
      if (existing) return state(existing);
    }
    if (await limited('start:' + ipKey(req), 15, 3600) || await limited('starts', 40, 60)) {
      return res.code(429).send({ error: 'Demo session limit reached. Please try later.' });
    }
    const token = randomBytes(32).toString('hex');
    const session = { expiresAt: Date.now() + ttl * 1000, messages: [] };
    await redis.set(key(digest(token)), JSON.stringify(session), 'EX', ttl);
    if (sid) await redis.multi().del(key(sid)).publish(channel, sid).exec();
    res.setCookie(cookie, token, { httpOnly: true, secure: !development, sameSite: 'strict', path: '/', maxAge: ttl });
    console.log(JSON.stringify({ event: 'session', reset: path === '/reset' }));
    return state(session);
  });
}
app.get('/session', async (req, res) => {
  const session = await load(sessionId(req));
  return session ? state(session) : res.code(401).send(expired);
});

app.get('/events', async (req, res) => {
  const sid = sessionId(req);
  const session = await load(sid);
  if (!session) return res.code(401).send(expired);
  const clients = streams.get(sid) ?? new Set<ServerResponse>();
  if (clients.size >= 4 || streams.size >= 500) return res.code(429).send({ error: 'Too many open tabs.' });
  res.hijack();
  const client = res.raw;
  client.writeHead(200, {
    'Access-Control-Allow-Origin': req.headers.origin,
    'Access-Control-Allow-Credentials': 'true',
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no',
  });
  clients.add(client);
  streams.set(sid, clients);
  client.write(event(session));
  // Reconcile after transient pub/sub outages or API restarts.
  const heartbeat = setInterval(async () => {
    const current = await load(sid).catch(() => null);
    if (!current || !client.write(event(current))) client.end();
  }, 15_000);
  const expiry = setTimeout(() => client.end(), Math.max(1, session.expiresAt - Date.now()));
  client.on('close', () => {
    clearInterval(heartbeat);
    clearTimeout(expiry);
    clients.delete(client);
    if (!clients.size) streams.delete(sid);
  });
});

app.post<{ Body: { text: string; scenarioId: string; id: string } }>('/messages', {
  schema: { body: {
    type: 'object', required: ['text', 'scenarioId', 'id'], maxProperties: 3,
    properties: {
      text: { type: 'string', minLength: 1, maxLength: 600 },
      scenarioId: { type: 'string', enum: scenarios.map(item => item.id) },
      id: { type: 'string', format: 'uuid' },
    },
  } },
}, async (req, res) => {
  const sid = sessionId(req);
  const session = await load(sid);
  if (!session) return res.code(401).send(expired);
  const { id, scenarioId } = req.body;
  const text = neutralizeUntrusted(req.body.text).trim();
  const scenario = scenarios.find(item => item.id === scenarioId);
  if (!scenario || !text || text.length > 600) return res.code(400).send({ error: 'Enter up to 600 characters.' });
  const duplicate = session.messages.find(message => message.id === id);
  if (duplicate) return duplicate.text === text && duplicate.scenarioId === scenarioId
    ? state(session) : res.code(409).send({ error: 'Message ID already used.' });
  const last = session.messages.at(-1);
  if (last && last.status !== 'done') return res.code(409).send({ error: 'Wait for the current reply.' });
  if (session.messages.length >= capacity || await limited('send:' + sid, 6, 60)
      || await limited('ip:' + ipKey(req), 20, 3600) || await limited('sends', 60, 60)) {
    return res.code(429).send({ error: 'Message limit reached. Please try later.' });
  }
  if (!await redis.exists('folio:heartbeat')) return res.code(503).send({ error: 'Support is restarting. Please retry.' });
  const next: Session = { ...session, messages: [...session.messages, {
    id, text, scenarioId: scenario.id, createdAt: Date.now(), status: 'queued',
  }] };
  if (!await replace(sid, session, next)) return res.code(409).send({ error: 'Session changed. Please retry.' });
  try {
    await queue.add('reply', { sid, id }, {
      jobId: sid + '-' + id, attempts: 2, backoff: { type: 'fixed', delay: 1000 },
      removeOnComplete: true, removeOnFail: true,
    });
  } catch {
    await replace(sid, next, session);
    throw new Error('Queue unavailable');
  }
  return res.code(202).send(state(next));
});

async function start() {
  await subscriber.subscribe(channel);
  await app.listen({ port: Number(process.env.PORT || 3000), host: development ? '127.0.0.1' : '0.0.0.0' });
}
async function stop() {
  for (const clients of streams.values()) for (const client of clients) client.end();
  await app.close();
  await queue.close();
  subscriber.disconnect();
  redis.disconnect();
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
start().catch(() => { console.error('API startup failed'); process.exit(1); });
