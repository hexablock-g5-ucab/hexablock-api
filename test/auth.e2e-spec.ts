import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { PASSWORD_HASHER } from './../src/application/ports/password-hasher.port';
import { USER_REPOSITORY } from './../src/application/ports/user-repository.port';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { BcryptPasswordHasher } from './../src/infrastructure/security/bcrypt-password-hasher';
import { InMemoryUserRepository } from './helpers/in-memory-user-repository';

const PROBLEM_JSON = /^application\/problem\+json/;
const PROBLEM_FIELDS = ['detail', 'instance', 'status', 'title', 'type'];
const TOKEN_REJECTED = 'Missing, invalid or expired access token.';

const PLAYER = {
  email: 'player@example.com',
  password: 'correct-horse',
  displayName: 'Player',
};

/** Signs tokens with the server's secret, to build tokens the server must refuse. */
function serverSigner(): JwtService {
  return new JwtService({ secret: process.env.JWT_SECRET });
}

describe('UC-104 Register, log in and read the player profile (e2e)', () => {
  let app: INestApplication<App>;
  let users: InMemoryUserRepository;

  beforeEach(async () => {
    // No database: the repository is the in-memory fake. bcrypt and JWT are real.
    users = new InMemoryUserRepository();
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(USER_REPOSITORY)
      .useValue(users)
      .overrideProvider(PASSWORD_HASHER)
      .useValue(await BcryptPasswordHasher.create(4))
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const register = (body: object = PLAYER) =>
    request(app.getHttpServer()).post('/auth/register').send(body);
  const login = (body: object) =>
    request(app.getHttpServer()).post('/auth/login').send(body);
  const me = (authorization?: string) => {
    const req = request(app.getHttpServer()).get('/me');
    return authorization === undefined
      ? req
      : req.set('Authorization', authorization);
  };

  async function tokenOf({ email, password }: typeof PLAYER) {
    const res = await login({ email, password });
    return (res.body as { accessToken: string }).accessToken;
  }

  describe('POST /auth/register', () => {
    // Register main flow, BR-104-3, BR-104-7
    it('should_return_201_with_the_profile_only_when_registering', async () => {
      // Act
      const res = await register();

      // Assert
      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(String) as string,
        email: 'player@example.com',
        displayName: 'Player',
        role: 'PLAYER',
      });
    });

    // BR-104-2
    it('should_return_400_without_creating_an_account_when_body_sets_a_role', async () => {
      // Act
      const res = await register({ ...PLAYER, role: 'ADMIN' });

      // Assert
      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(users.stored).toEqual([]);
    });

    // A2, BR-104-1
    it('should_return_409_without_echoing_the_email_when_it_is_taken_in_another_case', async () => {
      // Arrange
      await register();

      // Act
      const res = await register({ ...PLAYER, email: 'Player@Example.COM' });

      // Assert
      expect(res.status).toBe(409);
      expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(res.body).toMatchObject({
        status: 409,
        title: 'Conflict',
        detail: 'The email is already registered.',
      });
      expect(JSON.stringify(res.body).toLowerCase()).not.toContain(
        'player@example.com',
      );
    });

    // A2: two registrations of the same email at the same time
    it('should_create_one_account_when_two_registrations_race', async () => {
      // Act
      const responses = await Promise.all([register(), register()]);

      // Assert
      expect(responses.map((res) => res.status).sort((a, b) => a - b)).toEqual([
        201, 409,
      ]);
      expect(users.stored).toHaveLength(1);
    });
  });

  describe('POST /auth/login', () => {
    // Log in main flow
    it('should_return_200_with_only_an_access_token_when_credentials_are_valid', async () => {
      // Arrange
      await register();

      // Act
      const res = await login({
        email: 'PLAYER@example.com',
        password: PLAYER.password,
      });

      // Assert
      expect(res.status).toBe(200);
      expect(Object.keys(res.body)).toEqual(['accessToken']);
      expect(res.body.accessToken).toEqual(expect.any(String));
    });

    // A3, BR-104-4
    it('should_return_the_same_401_when_email_is_unknown_or_password_is_wrong', async () => {
      // Arrange
      await register();

      // Act
      const [unknownEmail, wrongPassword] = await Promise.all([
        login({ email: 'nobody@example.com', password: PLAYER.password }),
        login({ email: PLAYER.email, password: 'wrong-horse' }),
      ]);

      // Assert
      for (const res of [unknownEmail, wrongPassword]) {
        expect(res.status).toBe(401);
        expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
        expect(res.headers['www-authenticate']).toBe('Bearer');
      }
      expect(unknownEmail.body).toEqual(wrongPassword.body);
      expect(unknownEmail.body).toMatchObject({
        detail: 'Invalid email or password.',
      });
    });

    // A1, UC-104 open question 1
    it('should_return_400_when_the_correct_72_byte_password_has_extra_characters', async () => {
      // Arrange
      const password = 'a'.repeat(72);
      await register({ ...PLAYER, password });

      // Act
      const res = await login({
        email: PLAYER.email,
        password: `${password}b`,
      });

      // Assert
      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(res.body.detail).toBe(
        'password must be at most 72 bytes when UTF-8 encoded',
      );
    });
  });

  describe('GET /me', () => {
    // Read profile main flow, BR-104-7, BR-104-8
    it('should_return_the_profile_of_the_token_owner_when_the_token_is_valid', async () => {
      // Arrange
      const profile = (await register()).body as { id: string };
      await register({ ...PLAYER, email: 'other@example.com' });
      const token = await tokenOf(PLAYER);

      // Act
      const res = await me(`Bearer ${token}`);

      // Assert
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: profile.id,
        email: 'player@example.com',
        displayName: 'Player',
        role: 'PLAYER',
      });
    });

    // A4. Each case registers user-1 first, so only the token itself is at fault.
    it.each<[string, () => Promise<string | undefined>]>([
      ['missing', () => Promise.resolve(undefined)],
      ['not_a_jwt', () => Promise.resolve('Bearer not-a-jwt')],
      [
        'valid_but_sent_with_another_scheme',
        async () =>
          `Basic ${await serverSigner().signAsync(
            { sub: 'user-1', role: 'PLAYER' },
            { expiresIn: '1h' },
          )}`,
      ],
      [
        'expired',
        async () =>
          `Bearer ${await serverSigner().signAsync({
            sub: 'user-1',
            role: 'PLAYER',
            exp: Math.floor(Date.now() / 1000) - 60,
          })}`,
      ],
      [
        'signed_with_another_secret',
        async () =>
          `Bearer ${await new JwtService({
            secret: 'another-secret',
          }).signAsync({ sub: 'user-1', role: 'PLAYER' })}`,
      ],
    ])(
      'should_return_401_bearer_when_the_token_is_%s',
      async (_case, authorization) => {
        // Arrange
        await register();
        const header = await authorization();

        // Act
        const res = await me(header);

        // Assert
        expect(res.status).toBe(401);
        expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
        expect(res.headers['www-authenticate']).toBe('Bearer');
        expect(Object.keys(res.body).sort()).toEqual(PROBLEM_FIELDS);
        expect(res.body).toMatchObject({ status: 401, detail: TOKEN_REJECTED });
      },
    );

    // A5
    it('should_return_401_bearer_when_the_account_no_longer_exists', async () => {
      // Arrange: a valid token for an id that has no account
      const token = await serverSigner().signAsync(
        { sub: 'user-404', role: 'PLAYER' },
        { expiresIn: '1h' },
      );

      // Act
      const res = await me(`Bearer ${token}`);

      // Assert
      expect(res.status).toBe(401);
      expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(res.headers['www-authenticate']).toBe('Bearer');
      expect(res.body).toMatchObject({
        status: 401,
        detail: 'User not found.',
      });
    });
  });
});
