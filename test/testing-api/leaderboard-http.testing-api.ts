import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types';
import { CLOCK } from '../../src/application/ports/clock.port';
import { PASSWORD_HASHER } from '../../src/application/ports/password-hasher.port';
import { PLAYER_NAMES } from '../../src/application/ports/player-names.port';
import { SCORE_REPOSITORY } from '../../src/application/ports/score-repository.port';
import { USER_REPOSITORY } from '../../src/application/ports/user-repository.port';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import type { GameId } from '../../src/domain/games/supported-games';
import { Role } from '../../src/domain/users/user';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcrypt-password-hasher';
import type {
  RankedEntryResponseDto,
  ScoreEntryResponseDto,
} from '../../src/interfaces/http/leaderboard/leaderboard.dto';
import { FixedClock } from '../helpers/fixed-clock';
import { InMemoryPlayerNames } from '../helpers/in-memory-player-names';
import { InMemoryScoreRepository } from '../helpers/in-memory-score-repository';
import { InMemoryUserRepository } from '../helpers/in-memory-user-repository';
import { ScoreEntryMother } from '../mothers/score-entry.mother';

const PROBLEM_JSON = /^application\/problem\+json/;
const PROBLEM_FIELDS = ['detail', 'instance', 'status', 'title', 'type'];
const PASSWORD = 'correct-horse';

/** Players of the scenarios; each registers with its own email and name. */
export type Player = 'alice' | 'bob';
const DISPLAY_NAMES: Record<Player, string> = { alice: 'Alice', bob: 'Bob' };

/** A gameId as the client writes it in the path, valid or not. */
type PathGameId = string;

/**
 * UC-102 over HTTP: the whole app with its guard, pipes, validation and
 * problem+json filter. No database: the user, score and player-name ports
 * are in-memory fakes and the clock is fixed. bcrypt (cost 4) and JWT are
 * real.
 */
export class LeaderboardHttpTestAPI {
  private readonly users = new InMemoryUserRepository();
  private readonly scores = new InMemoryScoreRepository();
  private readonly tokens = new Map<Player, string>();
  private readonly userIds = new Map<Player, string>();
  private app?: INestApplication<App>;
  private response?: Response;

  async start(): Promise<this> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(USER_REPOSITORY)
      .useValue(this.users)
      .overrideProvider(SCORE_REPOSITORY)
      .useValue(this.scores)
      .overrideProvider(PLAYER_NAMES)
      .useValue(new InMemoryPlayerNames(this.users))
      .overrideProvider(CLOCK)
      .useValue(new FixedClock(ScoreEntryMother.submittedAt()))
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
      .send({ email, password: PASSWORD, displayName: DISPLAY_NAMES[player] });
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

  async givenThePlayerSubmitted(
    player: Player,
    gameId: PathGameId,
    body: object,
  ): Promise<this> {
    await this.whenThePlayerSubmits(player, gameId, body);
    return this;
  }

  /**
   * `count` other players, each with one game-wide Sort entry and a different
   * score, stored directly in the fakes so no request is spent on them.
   */
  async givenASortBoardOf(count: number): Promise<this> {
    const userIds: string[] = [];
    for (let i = 1; i <= count; i++) {
      const user = await this.users.create({
        email: `board-${i}@example.com`,
        passwordHash: 'not-used-here',
        displayName: `Player ${i}`,
        role: Role.PLAYER,
      });
      userIds.push(user.id);
    }
    for (const entry of ScoreEntryMother.storedBoard('hexa-sort', userIds)) {
      await this.scores.add(entry);
    }
    return this;
  }

  async whenThePlayerSubmits(
    player: Player,
    gameId: PathGameId,
    body: object,
  ): Promise<this> {
    this.response = await this.http()
      .post(`/games/${gameId}/scores`)
      .set('Authorization', `Bearer ${this.tokenOf(player)}`)
      .send(body);
    return this;
  }

  async whenSomeoneSubmitsWithoutAToken(
    gameId: PathGameId,
    body: object,
  ): Promise<this> {
    this.response = await this.http()
      .post(`/games/${gameId}/scores`)
      .send(body);
    return this;
  }

  async whenSomeoneSubmitsWithAForgedToken(
    gameId: PathGameId,
    body: object,
  ): Promise<this> {
    this.response = await this.http()
      .post(`/games/${gameId}/scores`)
      .set('Authorization', 'Bearer not-a-token')
      .send(body);
    return this;
  }

  /** Reads without a token: the leaderboard is public. */
  async whenSomeoneReads(
    gameId: PathGameId,
    query: Record<string, string> = {},
  ): Promise<this> {
    this.response = await this.http()
      .get(`/games/${gameId}/leaderboard`)
      .query(query);
    return this;
  }

  thenTheStoredEntryIs(expected: ScoreEntryResponseDto): this {
    expect(this.response?.status).toBe(201);
    expect(this.response?.body).toEqual(expected);
    return this;
  }

  thenTheBoardIs(expected: RankedEntryResponseDto[]): this {
    expect(this.response?.status).toBe(200);
    expect(this.response?.body).toEqual(expected);
    return this;
  }

  /** The board holds `count` rows, ranked 1 to `count`. */
  thenTheBoardHasRows(count: number): this {
    expect(this.response?.status).toBe(200);
    const rows = this.response?.body as RankedEntryResponseDto[];
    expect(rows.map((row) => row.rank)).toEqual(
      Array.from({ length: count }, (_, i) => i + 1),
    );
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

  thenNothingIsStored(): this {
    expect(this.scores.all()).toEqual([]);
    return this;
  }

  /** BR-102-6: the player's only entry is the game-wide one they submitted. */
  thenTheOnlyEntryOf(player: Player, gameId: GameId, score: number): this {
    const userId = this.userIdOf(player);
    const entries = this.scores
      .all()
      .filter((entry) => entry.userId === userId);
    expect(entries).toEqual([
      ScoreEntryMother.storedGameWideEntry(userId, gameId, score),
    ]);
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
