import { readFileSync, existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { Message, scenarios, simulate, Answer } from './core';
import { renderPrompt } from './guardrails/prompt-registry';
import { screenModelOutput } from './guardrails/output-policy';
import { GuidelineValidator } from './guardrails/guideline-validator';
import { limited, redis } from './store';

const secret = '/run/secrets/gemini';
const apiKey = existsSync(secret) ? readFileSync(secret, 'utf8').trim() : '';
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const system = renderPrompt('demo.folio.system');
const budget = Number(process.env.LLM_DAILY_BUDGET ?? 100);
if (!Number.isInteger(budget) || budget < 0 || budget > 1000) throw new Error('Invalid daily budget');

// Reuse the canonical deterministic pre-screen. No user-authored guidelines
// are accepted in this deployment, so no remote classifier is invoked.
const screening = new GuidelineValidator({ async validateGuideline() { return { status: 'valid' }; } });

export async function answer(messages: Message[]): Promise<Answer> {
  const request = messages.at(-1)!;
  const scenario = scenarios.find(item => item.id === request.scenarioId)!;
  const fallback = (reason: string) => simulate(scenario.id, reason);
  if (!apiKey) return fallback('Live AI is not configured.');
  const history = messages.filter(item => item.scenarioId === scenario.id).slice(-3);
  for (const item of history) {
    if ((await screening.validate({ content: item.text })).status !== 'valid') {
      return fallback('Message flagged by the safety filter.');
    }
  }
  const payload = JSON.stringify({
    policy: scenario.rule, conversation: history.map(item => ({ customer: item.text, reply: item.reply })),
  }).replace(/(BEGIN|END)_UNTRUSTED_SUPPORT_CONTEXT/gi, '[marker]');
  const context = renderPrompt('support.copilot.context', { payload });
  // Conservative UTF-8 byte ceiling for the combined input.
  if (Buffer.byteLength(context + system) > 4096) return fallback('Conversation context limit reached.');
  for (let attempt = 0; attempt < 2; attempt++) {
    if (await redis.exists('folio:breaker')) return fallback('Live AI temporarily paused.');
    if (await limited('rpm', 5, 60) || await limited('daily', budget, 86400)) {
      return fallback('Live AI allowance reached.');
    }
    const start = Date.now();
    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: context }] }],
          generationConfig: { maxOutputTokens: 512 },
        }),
      });
      console.log(JSON.stringify({ event: 'inference', model, ms: Date.now() - start, status: response.status }));
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status >= 500 && !attempt) { await wait(500); continue; }
        await redis.set('folio:breaker', '1', 'EX', response.status === 429 ? 120 : 45);
        return fallback(response.status === 429 ? 'Live AI quota reached.' : 'Live AI is unavailable.');
      }
      const data = await response.json() as {
        candidates?: { finishReason: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
        usageMetadata?: { promptTokenCount?: number; totalTokenCount?: number };
      };
      console.log(JSON.stringify({ event: 'usage', model, input: data.usageMetadata?.promptTokenCount, total: data.usageMetadata?.totalTokenCount }));
      const candidate = data.candidates?.[0];
      const reply = candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text).join('').trim();
      if (candidate?.finishReason !== 'STOP' || !reply || reply.length > 1200 || /https?:|www\.|[<>]/i.test(reply)) {
        return fallback('AI reply failed validation.');
      }
      screenModelOutput(reply);
      return { provider: 'gemini', reply };
    } catch {
      console.warn(JSON.stringify({ event: 'inference_error', ms: Date.now() - start }));
      await redis.set('folio:breaker', '1', 'EX', 45);
      return fallback('Live AI could not complete this request.');
    }
  }
  return fallback('Live AI unavailable.');
}
