import { Worker } from 'bullmq';
import { connection, latest, load, queueName, redis, replace } from './store';
import { answer } from './inference';
import { simulate } from './core';

const worker = new Worker<{ sid: string; id: string }>(queueName, async job => {
  const { sid, id } = job.data;
  const session = await load(sid);
  const message = session?.messages.at(-1);
  if (!session || !message || message.id !== id || message.status === 'done') return;
  const start = Date.now();
  const processing = latest(session, { status: 'processing' });
  if (!await replace(sid, session, processing)) return;
  const result = message.status === 'processing' || start - message.createdAt > 30000
    ? simulate(message.scenarioId, 'Live AI request interrupted.')
    : await answer(session.messages);
  await replace(sid, processing, latest(processing, { ...result, status: 'done' }));
  console.log(JSON.stringify({ event: 'reply', queueMs: start - message.createdAt, ms: Date.now() - start, provider: result.provider }));
}, { connection, concurrency: 2 });
worker.on('error', () => console.error('Worker unavailable'));
worker.on('failed', () => console.warn('Job failed'));

async function heartbeat() {
  if (worker.isRunning()) await redis.set('folio:heartbeat', '1', 'EX', 20).catch(() => {});
}
const interval = setInterval(heartbeat, 5000);
worker.on('ready', heartbeat);
async function stop() {
  clearInterval(interval);
  await worker.close();
  redis.disconnect();
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
