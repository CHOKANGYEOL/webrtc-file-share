import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const host = process.env.API_HOST?.trim() || '127.0.0.1';
  await app.listen(Number(process.env.PORT ?? 3000), host);
}

void bootstrap();
