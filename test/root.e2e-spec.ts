import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

describe('Root (e2e)', () => {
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

  it('should_redirect_to_docs_when_the_root_is_requested', async () => {
    // Act
    const res = await request(app.getHttpServer()).get('/');

    // Assert
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/docs');
  });

  it('should_leave_the_root_out_of_the_document_when_reading_docs_json', async () => {
    // Act
    const res = await request(app.getHttpServer()).get('/docs-json');

    // Assert
    const doc = res.body as { paths: Record<string, unknown> };
    expect(res.status).toBe(200);
    expect(doc.paths).not.toHaveProperty(['/']);
  });
});
