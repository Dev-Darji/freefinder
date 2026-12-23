import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('GET /api/health', () => {
  it('answers 200 with a small status payload and no configuration details', async () => {
    const res = await request(createApp()).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      success: true,
      error: null,
      data: { status: 'ok', message: 'Backend is running' },
    });
    const body = res.body as { data: Record<string, unknown> };
    expect(Object.keys(body.data).sort()).toEqual(
      ['database', 'message', 'status', 'timestamp', 'uptimeSeconds'].sort(),
    );
  });

  it('is not counted by the API rate limiter, so keep-alive pings never get a 429', async () => {
    const app = createApp();
    // The API limiter allows 200 requests per window; go past it.
    for (let i = 0; i < 205; i += 1) {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
    }
  });
});
