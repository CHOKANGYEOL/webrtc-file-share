import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

export function createApp() {
  const origins = process.env.CLIENT_ORIGINS ?? 'http://localhost:8081';
  return NestFactory.create(AppModule, {
    bodyParser: false,
    cors: { origin: origins.split(',').map((origin) => origin.trim()) },
  });
}
