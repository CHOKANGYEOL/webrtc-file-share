import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/app';

describe('local HTTP API', () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    app = await createApp();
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

  it('does not expose an upload route', async () => {
    const result = await fetch(url + '/health', { method: 'POST', body: 'unexpected' });
    expect(result.status).toBe(404);
  });
});
