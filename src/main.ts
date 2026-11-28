import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadEnv } from './infrastructure/config/env';

async function bootstrap() {
  // Local development reads .env; variables already set take precedence.
  // The container image has no .env file.
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);
  // Swagger UI at /docs, OpenAPI JSON at /docs-json; see app.setup.ts.
  configureApp(app);
  // As PID 1 in the container, Node ignores SIGTERM without a handler.
  app.enableShutdownHooks();
  await app.listen(env.port);
}
void bootstrap();
