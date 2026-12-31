import Redis from 'ioredis';
import { createHash } from 'node:crypto';
import { Message } from './core';

const url = process.env.REDIS_URL;
if (!url) throw new Error('REDIS_URL required');
export const connection = { url };
export const queueName = 'folio';
export const redis = new Redis(url, { maxRetriesPerRequest: 1, commandTimeout: 3000 });
redis.on('error', () => console.error('Redis unavailable'));
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const key = (sid: string) => 'folio:session:' + sid;
export const channel = 'folio:events';
export type Session = { expiresAt: number; messages: Message[] };

export async function limited(scope: string, max: number, seconds: number) {
  const count = await redis.eval(`
    local n = redis.call('incr', KEYS[1])
    if n == 1 then redis.call('expire', KEYS[1], ARGV[1]) end
    return n`, 1, 'folio:rate:' + scope, seconds);
  return Number(count) > max;
}

export async function load(sid: string): Promise<Session | null> {
  const value = await redis.get(key(sid));
  return value ? JSON.parse(value) : null;
}

// Compare the whole bounded snapshot, preserving the original expiry. A stale
// worker cannot write to a deleted session or clobber a concurrent update.
export async function replace(sid: string, before: Session, after: Session) {
  return await redis.eval(`
    if redis.call('get', KEYS[1]) ~= ARGV[1] then return 0 end
    redis.call('set', KEYS[1], ARGV[2], 'KEEPTTL')
    redis.call('publish', ARGV[3], ARGV[4])
    return 1`, 1, key(sid), JSON.stringify(before), JSON.stringify(after), channel, sid);
}

export function latest(session: Session, patch: Partial<Message>): Session {
  const last = session.messages.at(-1)!;
  return { ...session, messages: [...session.messages.slice(0, -1), { ...last, ...patch }] };
}
