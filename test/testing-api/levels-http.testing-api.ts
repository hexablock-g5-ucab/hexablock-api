import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types';
import { LEVEL_REPOSITORY } from '../../src/application/ports/level-repository.port';
import { PASSWORD_HASHER } from '../../src/application/ports/password-hasher.port';
import { USER_REPOSITORY } from '../../src/application/ports/user-repository.port';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { Role } from '../../src/domain/users/user';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcrypt-password-hasher';
import type {
  LevelDefinitionResponseDto,
  UpsertLevelRequestDto,
} from '../../src/interfaces/http/levels/levels.dto';
import { InMemoryLevelRepository } from '../helpers/in-memory-level-repository';
import { InMemoryUserRepository } from '../helpers/in-memory-user-repository';
import { LevelDefinitionMother } from '../mothers/level-definition.mother';
import { type AccountRegistration, UserMother } from '../mothers/user.mother';

const PROBLEM_JSON = /^application\/problem\+json/;
const PROBLEM_FIELDS = ['detail', 'instance', 'status', 'title', 'type'];

/** A gameId or levelId as the client writes it in the path, valid or not. */
type PathSegment = string;

/**
 * UC-103 over HTTP: the whole app with its guards, pipes, validation and
 * problem+json filter. No database: the user and level ports are in-memory
 * fakes. bcrypt (cost 4) and JWT are real. The admin account is stored with
 * the admin role directly, as the one-off promotion of D1 leaves it, and logs
 * in through the API.
 */
export class LevelsHttpTestAPI {
  private readonly users = new InMemoryUserRepository();
  private readonly levels = new InMemoryLevelRepository();
  private hasher?: BcryptPasswordHasher;
  private app?: INestApplication<App>;
  private adminToken?: string;
  private playerToken?: string;
  private readBack?: LevelDefinitionResponseDto;
  private response?: Response;

  async start(): Promise<this> {
    this.hasher = await BcryptPasswordHasher.create(4);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(USER_REPOSITORY)
      .useValue(this.users)
      .overrideProvider(LEVEL_REPOSITORY)
      .useValue(this.levels)
      .overrideProvider(PASSWORD_HASHER)
      .useValue(this.hasher)
      .compile();
    this.app = moduleRef.createNestApplication();
    configureApp(this.app);
    await this.app.init();
    return this;
  }

  async stop(): Promise<void> {
    await this.app?.close();
  }

  /** An account with the admin role, logged in through the API. */
  async givenALoggedInAdmin(): Promise<this> {
    const admin = UserMother.adminRegistration();
    await this.users.create({
      email: admin.email,
      passwordHash: await this.passwordHasher().hash(admin.password),
      displayName: admin.displayName,
      role: Role.ADMIN,
    });
    this.adminToken = await this.logIn(admin);
    return this;
  }

  /** A player who registered and logged in through the API, as the app does. */
  async givenALoggedInPlayer(): Promise<this> {
    const player = UserMother.playerRegistration();
    await this.http().post('/auth/register').send(player);
    this.playerToken = await this.logIn(player);
    return this;
  }

  givenSortLevelsStoredOutOfOrder(): this {
    this.levels.seed(...LevelDefinitionMother.storedSortLevelsOutOfOrder());
    return this;
  }

  givenALevelOfAnotherGameUnderASortId(): this {
    this.levels.seed(LevelDefinitionMother.storedLevelOfAnotherGame());
    return this;
  }

  async givenTheAdminPublished(
    gameId: PathSegment,
    levelId: PathSegment,
    body: UpsertLevelRequestDto,
  ): Promise<this> {
    await this.whenTheAdminPublishes(gameId, levelId, body);
    return this;
  }

  /** Keeps the first level the public read returns, to send it back later. */
  async givenTheAdminReadTheLevelsOf(gameId: PathSegment): Promise<this> {
    await this.whenSomeoneReads(gameId);
    this.readBack = (
      this.lastResponse().body as LevelDefinitionResponseDto[]
    )[0];
    return this;
  }

  /** Reads without a token: the level list is public. */
  async whenSomeoneReads(gameId: PathSegment): Promise<this> {
    this.response = await this.http().get(`/games/${gameId}/levels`);
    return this;
  }

  async whenTheAdminPublishes(
    gameId: PathSegment,
    levelId: PathSegment,
    body: UpsertLevelRequestDto,
  ): Promise<this> {
    this.response = await this.publish(gameId, levelId, body, this.adminToken);
    return this;
  }

  /** BR-103-9: the level read back is sent unchanged, `version` included. */
  async whenTheAdminSendsBackTheLevelItRead(): Promise<this> {
    if (!this.readBack) throw new Error('The admin has not read the levels');
    const { gameId, levelId } = this.readBack;
    this.response = await this.publish(
      gameId,
      levelId,
      this.readBack,
      this.adminToken,
    );
    return this;
  }

  async whenThePlayerPublishes(
    gameId: PathSegment,
    levelId: PathSegment,
    body: UpsertLevelRequestDto,
  ): Promise<this> {
    this.response = await this.publish(gameId, levelId, body, this.playerToken);
    return this;
  }

  async whenSomeonePublishesWithoutAToken(
    gameId: PathSegment,
    levelId: PathSegment,
    body: UpsertLevelRequestDto,
  ): Promise<this> {
    this.response = await this.publish(gameId, levelId, body);
    return this;
  }

  async whenSomeonePublishesWithAForgedToken(
    gameId: PathSegment,
    levelId: PathSegment,
    body: UpsertLevelRequestDto,
  ): Promise<this> {
    this.response = await this.publish(gameId, levelId, body, 'not-a-token');
    return this;
  }

  /** D3: create and update both answer 200 with the stored envelope. */
  thenTheStoredLevelIs(expected: LevelDefinitionResponseDto): this {
    expect(this.response?.status).toBe(200);
    expect(this.response?.body).toEqual(expected);
    return this;
  }

  thenTheLevelsAre(expected: LevelDefinitionResponseDto[]): this {
    expect(this.response?.status).toBe(200);
    expect(this.response?.body).toEqual(expected);
    return this;
  }

  thenTheRequestIsRejected(status: number, detail?: string): this {
    const response = this.lastResponse();
    const body = response.body as Record<string, unknown>;
    expect(response.status).toBe(status);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(Object.keys(body).sort()).toEqual(PROBLEM_FIELDS);
    if (detail !== undefined) {
      expect(body.detail).toEqual(expect.stringContaining(detail));
    }
    return this;
  }

  /** A3: the 401 names the scheme the client must authenticate with. */
  thenTheClientIsAskedForABearerToken(): this {
    this.thenTheRequestIsRejected(
      401,
      'Missing, invalid or expired access token.',
    );
    expect(this.response?.headers['www-authenticate']).toBe('Bearer');
    return this;
  }

  /** A2: the problem never echoes the colour the admin sent. */
  thenTheProblemDoesNotEchoTheUnlistedColor(): this {
    expect(JSON.stringify(this.lastResponse().body)).not.toContain(
      LevelDefinitionMother.unlistedGoalColor(),
    );
    return this;
  }

  /** Postcondition (failure): stored levels unchanged. */
  thenNothingIsStored(): this {
    expect(this.levels.saveCalls).toEqual([]);
    return this;
  }

  /** A6: an identical republish writes nothing after the first publication. */
  thenTheLevelWasWrittenOnce(): this {
    expect(this.levels.saveCalls).toHaveLength(1);
    return this;
  }

  private async logIn(account: AccountRegistration): Promise<string> {
    const loggedIn = await this.http()
      .post('/auth/login')
      .send({ email: account.email, password: account.password });
    return (loggedIn.body as { accessToken: string }).accessToken;
  }

  private publish(
    gameId: PathSegment,
    levelId: PathSegment,
    body: object,
    token?: string,
  ) {
    const put = this.http().put(`/games/${gameId}/levels/${levelId}`);
    return (
      token === undefined ? put : put.set('Authorization', `Bearer ${token}`)
    ).send(body);
  }

  private lastResponse(): Response {
    if (!this.response) throw new Error('No request was sent');
    return this.response;
  }

  private passwordHasher(): BcryptPasswordHasher {
    if (!this.hasher) throw new Error('The app has not started');
    return this.hasher;
  }

  private http() {
    if (!this.app) throw new Error('The app has not started');
    return request(this.app.getHttpServer());
  }
}
