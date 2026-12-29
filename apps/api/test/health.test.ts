import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/app';

describe('local HTTP API', () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    const previous = process.env.CLIENT_ORIGINS;
    try {
      process.env.CLIENT_ORIGINS = 'http://localhost:6543, http://localhost:6544';
      app = await createApp();
    } finally {
      if (previous === undefined) delete process.env.CLIENT_ORIGINS;
      else process.env.CLIENT_ORIGINS = previous;
    }
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports health as JSON', async () => {
    const result = await fetch(url + '/health');
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ status: 'ok' });
  });

  it.each(['http://localhost:6543', 'http://localhost:6544'])(
    'allows the configured web origin %s',
    async (origin) => {
      const response = await fetch(url + '/health', { headers: { Origin: origin } });
      expect(response.status).toBe(200);
      expect(response.headers.get('access-control-allow-origin')).toBe(origin);
    },
  );

  it('does not grant the default web origin access after an override', async () => {
    const response = await fetch(url + '/health', { headers: { Origin: 'http://localhost:8081' } });
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('does not expose an upload route', async () => {
    const result = await fetch(url + '/health', { method: 'POST', body: 'unexpected' });
    expect(result.status).toBe(404);
  });
});
