import { describe, expect, it, afterAll } from 'vitest';
import { loadEnv } from '../../config/env.js';
import { buildApp } from '../../app.js';

const env = loadEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/lupe_ai_test',
});

const app = await buildApp(env);

afterAll(async () => {
  await app.close();
});

describe('GET /health', () => {
  it('responde 200 con estado ok', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('lupe-ai-api');
  });
});
