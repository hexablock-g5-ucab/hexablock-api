import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types';
import { PASSWORD_HASHER } from '../../src/application/ports/password-hasher.port';
import { PROGRESS_REPOSITORY } from '../../src/application/ports/progress-repository.port';
import { USER_REPOSITORY } from '../../src/application/ports/user-repository.port';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcrypt-password-hasher';
import type { GameProgressResponseDto } from '../../src/interfaces/http/progress/progress.dto';
import { InMemoryProgressRepository } from '../helpers/in-memory-progress-repository';
import { InMemoryUserRepository } from '../helpers/in-memory-user-repository';

const PROBLEM_JSON = /^application\/problem\+json/;
const PROBLEM_FIELDS = ['detail', 'instance', 'status', 'title', 'type'];
const PASSWORD = 'correct-horse';

/** Players of the scenarios; each registers with its own email. */
export type Player = 'alice' | 'bob';

/** A gameId as the client writes it in the path, valid or not. */
type PathGameId = string;

/**
 * UC-101 over HTTP: the whole app with its guard, pipes, validation and
 * problem+json filter. No database: the user and progress repositories are
 * in-memory fakes. bcrypt (cost 4) and JWT are real.
 */
export class ProgressHttpTestAPI {
  private readonly users = new InMemoryUserRepository();
  private readonly progress = new InMemoryProgressRepository();
  private readonly tokens = new Map<Player, string>();
  private readonly userIds = new Map<Player, string>();
  private app?: INestApplication<App>;
  private response?: Response;

  async start(): Promise<this> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(USER_REPOSITORY)
      .useValue(this.users)
      .overrideProvider(PROGRESS_REPOSITORY)
      .useValue(this.progress)
      .overrideProvider(PASSWORD_HASHER)
      .useValue(await BcryptPasswordHasher.create(4))
      .compile();
    this.app = moduleRef.createNestApplication();
    configureApp(this.app);
    await this.app.init();
    return this;
  }

  async stop(): Promise<void> {
    await this.app?.close();
  }

  /** Registers the player and logs in through the API, as the app does. */
  async givenALoggedInPlayer(player: Player): Promise<this> {
    const email = `${player}@example.com`;
    const registered = await this.http()
      .post('/auth/register')
      .send({ email, password: PASSWORD, displayName: player });
    const loggedIn = await this.http()
      .post('/auth/login')
      .send({ email, password: PASSWORD });
    this.userIds.set(player, (registered.body as { id: string }).id);
    this.tokens.set(
      player,
      (loggedIn.body as { accessToken: string }).accessToken,
    );
    return this;
  }

  async givenThePlayerSynced(
    player: Player,
    gameId: PathGameId,
    body: object,
  ): Promise<this> {
    await this.whenThePlayerSyncs(player, gameId, body);
    return this;
  }

  async whenThePlayerSyncs(
    player: Player,
    gameId: PathGameId,
    body: object,
  ): Promise<this> {
    this.response = await this.http()
      .put(`/progress/${gameId}`)
      .set('Authorization', `Bearer ${this.tokenOf(player)}`)
      .send(body);
    return this;
  }

  async whenThePlayerReads(player: Player, gameId: PathGameId): Promise<this> {
    this.response = await this.http()
      .get(`/progress/${gameId}`)
      .set('Authorization', `Bearer ${this.tokenOf(player)}`);
    return this;
  }

  async whenSomeoneReadsWithoutAToken(gameId: PathGameId): Promise<this> {
    this.response = await this.http().get(`/progress/${gameId}`);
    return this;
  }

  async whenSomeoneSyncsWithoutAToken(
    gameId: PathGameId,
    body: object,
  ): Promise<this> {
    this.response = await this.http().put(`/progress/${gameId}`).send(body);
    return this;
  }

  async whenSomeoneReadsWithAForgedToken(gameId: PathGameId): Promise<this> {
    this.response = await this.http()
      .get(`/progress/${gameId}`)
      .set('Authorization', 'Bearer not-a-token');
    return this;
  }

  thenTheProgressIs(expected: GameProgressResponseDto): this {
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

  /** A2: the 401 names the scheme the client must authenticate with. */
  thenTheClientIsAskedForABearerToken(): this {
    this.thenTheRequestIsRejected(
      401,
      'Missing, invalid or expired access token.',
    );
    expect(this.response?.headers['www-authenticate']).toBe('Bearer');
    return this;
  }

  thenNothingIsStoredFor(player: Player, gameId: 'hexa-sort'): this {
    expect(this.progress.stored(this.userIdOf(player), gameId)).toBeNull();
    expect(this.progress.updateCalls).toEqual([]);
    return this;
  }

  thenNothingIsStored(): this {
    expect(this.progress.updateCalls).toEqual([]);
    expect(this.progress.findCalls).toEqual([]);
    return this;
  }

  private lastResponse(): Response {
    if (!this.response) throw new Error('No request was sent');
    return this.response;
  }

  private http() {
    if (!this.app) throw new Error('The app has not started');
    return request(this.app.getHttpServer());
  }

  private tokenOf(player: Player): string {
    const token = this.tokens.get(player);
    if (!token) throw new Error(`${player} has not logged in`);
    return token;
  }

  private userIdOf(player: Player): string {
    const id = this.userIds.get(player);
    if (!id) throw new Error(`${player} has not registered`);
    return id;
  }
}
