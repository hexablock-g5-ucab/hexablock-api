import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

describe('Liveness (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should_return_200_ok_when_health_is_called_without_a_token', async () => {
    // Act
    const res = await request(app.getHttpServer()).get('/health');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('should_document_health_as_public_when_reading_docs_json', async () => {
    // Act
    const res = await request(app.getHttpServer()).get('/docs-json');

    // Assert
    const doc = res.body as {
      paths: Record<
        string,
        { get?: { security?: unknown; responses: Record<string, unknown> } }
      >;
    };
    const operation = doc.paths['/health']?.get;
    expect(operation?.responses).toHaveProperty('200');
    expect(operation?.security).toBeUndefined();
  });
});
