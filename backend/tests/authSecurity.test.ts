import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env, loadEnv } from '../src/config/env.js';

describe('Live server secrets', () => {
  it('replaces published secrets and blocks sign-in with a published password', () => {
    const live = loadEnv({ NODE_ENV: 'production' });
    expect(live.JWT_SECRET).not.toContain('dev-only');
    expect(live.JWT_REFRESH_SECRET).not.toContain('dev-only');
    expect(live.JWT_REFRESH_SECRET).not.toBe(live.JWT_SECRET);
    expect(live.LOGIN_ENABLED).toBe(false);
    expect(loadEnv({ RENDER: 'true' }).LOGIN_ENABLED).toBe(false);
  });

  it('keeps private values and derives a stable refresh secret when only that is missing', () => {
    const source = {
      NODE_ENV: 'production',
      JWT_SECRET: 'a-private-secret-for-this-test',
      WORKSPACE_ADMIN_PASSWORD: 'a-private-password',
    };
    const live = loadEnv(source);
    expect(live.JWT_SECRET).toBe(source.JWT_SECRET);
    expect(live.LOGIN_ENABLED).toBe(true);
    expect(live.JWT_REFRESH_SECRET).not.toContain('dev-only');
    expect(loadEnv(source).JWT_REFRESH_SECRET).toBe(live.JWT_REFRESH_SECRET);
  });

  it('leaves local development unchanged', () => {
    expect(loadEnv({}).LOGIN_ENABLED).toBe(true);
  });
});

describe('Access without signing in', () => {
  it('refuses every workspace route', async () => {
    const app = createApp();
    const paths = [
      '/api/leads',
      '/api/studio/dataset',
      '/api/settings',
      '/api/campaigns',
      '/api/dashboard/summary',
      '/api/analytics/overview',
      '/api/discovery/quota',
      '/api/autopilot/plan',
    ];
    const statuses = await Promise.all(paths.map(async (p) => (await request(app).get(p)).status));
    expect(statuses).toEqual(paths.map(() => 401));
  });

  it('blocks a visitor after 3 wrong passwords, even with the right one', async () => {
    const app = createApp();
    const attempt = async (password: string) =>
      (
        await request(app)
          .post('/api/auth/login')
          .send({ email: env.WORKSPACE_ADMIN_EMAIL, password })
      ).status;
    const right = env.WORKSPACE_ADMIN_PASSWORD;

    // A correct sign-in forgets earlier mistakes.
    expect(await attempt('wrong-password')).toBe(401);
    expect(await attempt('wrong-password')).toBe(401);
    expect(await attempt(right)).toBe(200);

    expect(await attempt('wrong-password')).toBe(401);
    expect(await attempt('wrong-password')).toBe(401);
    expect(await attempt('wrong-password')).toBe(429);
    expect(await attempt(right)).toBe(429);
  });
});
