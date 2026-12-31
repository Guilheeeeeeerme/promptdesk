import { copyFileSync, mkdirSync } from 'node:fs';

// Compile the canonical guardrails without importing the privileged NestJS app.
mkdirSync('src/guardrails', { recursive: true });
for (const file of ['prompt-registry', 'untrusted', 'output-policy', 'guideline-validator']) {
  copyFileSync('../chat-worker/src/' + file + '.ts', 'src/guardrails/' + file + '.ts');
}
mkdirSync('dist/prompts', { recursive: true });
copyFileSync('../chat-worker/prompts/registry.yml', 'dist/prompts/registry.yml');
