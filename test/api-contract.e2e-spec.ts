import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

type Method = 'get' | 'post' | 'put';

interface RouteCase {
  method: Method;
  path: string;
  body?: object;
}

const PROBLEM_JSON = /^application\/problem\+json/;

const VALID_LEVEL = {
  schemaVersion: 1,
  order: 1,
  difficulty: 'easy',
  board: { shape: 'hexagon', radius: 3 },
  spec: {
    goal: { type: 'score', target: 500 },
    colors: ['red', 'blue'],
    seed: 42,
  },
};

/**
 * The routes behind JwtAuthGuard, with a body that passes validation. Every
 * route of the v6.3 contract is implemented; the auth, progress, leaderboard
 * and levels routes are covered by their own e2e suites.
 */
const PROTECTED_ROUTES: RouteCase[] = [
  {
    method: 'put',
    path: '/games/hexa-sort/levels/sort-001',
    body: VALID_LEVEL,
  },
  {
    method: 'post',
    path: '/games/hexa-merge/scores',
    body: { score: 4500, moves: 37, elapsedMs: 95000 },
  },
  { method: 'get', path: '/progress/hexa-lines' },
  {
    method: 'put',
    path: '/progress/hexa-sort',
    body: {
      bestScore: 1200,
      data: { anything: true },
      levels: [
        {
          levelId: 'sort-001',
          bestScore: 1200,
          completedAt: '2026-11-25T10:00:00.000Z',
        },
      ],
    },
  },
];

interface OpenApiResponse {
  content?: Record<string, { example?: { status?: number } }>;
}
type OpenApiPaths = Record<
  string,
  Record<string, { responses: Record<string, OpenApiResponse> }>
>;

describe('API contract v6.3 (e2e)', () => {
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

  function send({ method, path, body }: RouteCase) {
    const req = request(app.getHttpServer())[method](path);
    return body ? req.send(body) : req;
  }

  // UC-101 A2, UC-102 A2, UC-103 A3: progress, score submission and level publication are protected
  it.each(PROTECTED_ROUTES)(
    'should_return_401_problem_json_when_calling $method $path without a token',
    async (route) => {
      // Act
      const res = await send(route);

      // Assert
      expect(res.status).toBe(401);
      expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(res.headers['www-authenticate']).toBe('Bearer');
      expect(res.body).toMatchObject({
        status: 401,
        title: 'Unauthorized',
        instance: route.path,
      });
    },
  );

  it('should_return_400_problem_json_when_gameId_is_unknown', async () => {
    // Arrange
    const path = '/games/hexa-fit/leaderboard';

    // Act
    const res = await request(app.getHttpServer()).get(path);

    // Assert
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(res.body).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: 'gameId must be one of: hexa-lines, hexa-sort, hexa-merge',
      instance: path,
    });
  });

  it('should_not_echo_the_body_when_json_is_malformed', async () => {
    // Act
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"password": hunter2}');

    // Assert
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(res.body.detail).toBe('Request body is not valid JSON.');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });

  it('should_show_an_example_of_its_own_status_for_every_problem_response', async () => {
    // Act
    const res = await request(app.getHttpServer()).get('/docs-json');

    // Assert: one row per documented problem response, with its example status
    const paths = (res.body as { paths: OpenApiPaths }).paths;
    const examples = Object.entries(paths).flatMap(([path, item]) =>
      Object.entries(item).flatMap(([method, operation]) =>
        Object.entries(operation.responses)
          .filter(([code]) => Number(code) >= 400)
          .map(([code, response]) => ({
            route: `${method.toUpperCase()} ${path} ${code}`,
            status:
              response.content?.['application/problem+json']?.example?.status,
          })),
      ),
    );
    expect(examples.length).toBeGreaterThan(0);
    for (const { route, status } of examples) {
      expect({ route, status }).toEqual({
        route,
        status: Number(route.split(' ')[2]),
      });
    }
  });

  it('should_document_only_400_and_401_problems_on_the_progress_routes', async () => {
    // Act
    const res = await request(app.getHttpServer()).get('/docs-json');

    // Assert
    const progress = (res.body as { paths: OpenApiPaths }).paths[
      '/progress/{gameId}'
    ];
    for (const method of ['get', 'put']) {
      const problems = Object.keys(progress[method].responses).filter(
        (code) => Number(code) >= 400,
      );
      expect({ method, problems }).toEqual({
        method,
        problems: ['400', '401'],
      });
    }
  });

  // UC-102, UC-103: reads are public, writes are protected, no route answers 501
  it.each([
    ['/games/{gameId}/scores', 'post', ['400', '401']],
    ['/games/{gameId}/leaderboard', 'get', ['400']],
    ['/games/{gameId}/levels', 'get', ['400']],
    ['/games/{gameId}/levels/{levelId}', 'put', ['400', '401', '403']],
  ])(
    'should_document_only_its_own_problems_on_%s',
    async (path, method, expected) => {
      // Act
      const res = await request(app.getHttpServer()).get('/docs-json');

      // Assert
      const operation = (res.body as { paths: OpenApiPaths }).paths[path][
        method
      ];
      const problems = Object.keys(operation.responses).filter(
        (code) => Number(code) >= 400,
      );
      expect(problems).toEqual(expected);
    },
  );

  it('should_list_every_contract_route_when_reading_docs_json', async () => {
    // Act
    const res = await request(app.getHttpServer()).get('/docs-json');

    // Assert
    expect(res.status).toBe(200);
    const doc = res.body as {
      info: { title: string };
      paths: Record<string, Record<string, unknown>>;
      components: { securitySchemes: Record<string, unknown> };
    };
    expect(doc.info.title).toBe('HexaBlock API');
    expect(doc.components.securitySchemes).toHaveProperty('bearer');
    const operations = Object.entries(doc.paths).flatMap(([path, item]) =>
      Object.keys(item).map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(operations).toEqual(
      expect.arrayContaining([
        'POST /auth/register',
        'POST /auth/login',
        'GET /me',
        'GET /progress/{gameId}',
        'PUT /progress/{gameId}',
        'POST /games/{gameId}/scores',
        'GET /games/{gameId}/leaderboard',
        'GET /games/{gameId}/levels',
        'PUT /games/{gameId}/levels/{levelId}',
      ]),
    );
  });
});
