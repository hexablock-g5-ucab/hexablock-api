import type { Prisma, PrismaClient } from '@prisma/client';
import type { LevelRepository } from '../../application/ports/level-repository.port';
import {
  type GameId,
  isSupportedGame,
} from '../../domain/games/supported-games';
import { assertValidBoard, type BoardSpec } from '../../domain/levels/board';
import { isPlainObject } from '../../domain/levels/json-value';
import {
  LEVEL_DIFFICULTIES,
  LevelDefinition,
  type LevelDifficulty,
  type LevelSpec,
} from '../../domain/levels/level-definition';

/**
 * The part of the Prisma client this adapter uses. `PrismaService` extends
 * `PrismaClient`, so the module wiring can pass it through a factory.
 */
export type LevelPrismaClient = Pick<PrismaClient, 'level'>;

/** The columns a LevelDefinition needs; `updatedAt` stays in the database. */
const LEVEL_FIELDS = {
  gameId: true,
  levelId: true,
  version: true,
  schemaVersion: true,
  sortOrder: true,
  difficulty: true,
  board: true,
  spec: true,
} as const satisfies Prisma.LevelSelect;

type LevelRow = Prisma.LevelGetPayload<{ select: typeof LEVEL_FIELDS }>;

/**
 * Prisma adapter of the level port (UC-103). Every query filters by `gameId`
 * (BR-103-8, statement 3.6).
 *
 * Concurrent publishes of the same level are accepted (AI-018, decision D1):
 * both can write the same next version and the last write wins. The row always
 * holds one complete level, because `save` writes it in a single statement.
 */
export class PrismaLevelRepository implements LevelRepository {
  constructor(private readonly prisma: LevelPrismaClient) {}

  /** No `orderBy`: GetLevelsUseCase sorts (BR-103-6). */
  async listByGame(gameId: GameId): Promise<LevelDefinition[]> {
    const rows = await this.prisma.level.findMany({
      where: { gameId },
      select: LEVEL_FIELDS,
    });
    return rows.map(toLevelDefinition);
  }

  async find(gameId: GameId, levelId: string): Promise<LevelDefinition | null> {
    const row = await this.prisma.level.findUnique({
      where: { gameId_levelId: { gameId, levelId } },
      select: LEVEL_FIELDS,
    });
    return row === null ? null : toLevelDefinition(row);
  }

  /**
   * One upsert creates or replaces the whole level, board and spec together
   * (BR-103-5). The version comes from the entity, not the column default.
   */
  async save(level: LevelDefinition): Promise<void> {
    const { gameId, levelId } = level;
    const content = {
      version: level.version,
      schemaVersion: level.schemaVersion,
      sortOrder: level.order,
      // An explicit null: `undefined` would keep a stored difficulty (BR-103-7).
      difficulty: level.difficulty,
      board: toJson(level.board),
      spec: toJson(level.spec),
    };
    await this.prisma.level.upsert({
      where: { gameId_levelId: { gameId, levelId } },
      create: { gameId, levelId, ...content },
      update: content,
      select: { levelId: true },
    });
  }
}

/**
 * `gameId` comes from the row, not from the arguments, so the envelope shows
 * the game the row really belongs to. Stored data that breaks the level rules
 * is a server fault: it fails with a plain Error, never with the domain error
 * that tells a publisher their input is invalid.
 */
function toLevelDefinition(row: LevelRow): LevelDefinition {
  if (!isSupportedGame(row.gameId)) {
    throw new Error('A stored level has an unsupported gameId');
  }
  return LevelDefinition.create({
    gameId: row.gameId,
    levelId: row.levelId,
    schemaVersion: row.schemaVersion,
    version: row.version,
    order: row.sortOrder,
    difficulty: toDifficulty(row.difficulty),
    board: toBoard(row.board),
    spec: toSpec(row.spec),
  });
}

function toDifficulty(value: string | null): LevelDifficulty | null {
  if (value !== null && !isDifficulty(value)) {
    throw new Error('A stored level has an invalid difficulty');
  }
  return value;
}

function isDifficulty(value: string): value is LevelDifficulty {
  return (LEVEL_DIFFICULTIES as readonly string[]).includes(value);
}

function toBoard(value: Prisma.JsonValue): BoardSpec {
  try {
    assertValidBoard(value);
  } catch (error) {
    throw new Error('A stored level has an invalid board', { cause: error });
  }
  return value;
}

function toSpec(value: Prisma.JsonValue): LevelSpec {
  if (!isPlainObject(value)) {
    throw new Error('A stored level has an invalid spec');
  }
  return value;
}

/** Board and spec are JSON values already checked by the domain. */
function toJson(value: BoardSpec | LevelSpec): Prisma.InputJsonObject {
  return value as unknown as Prisma.InputJsonObject;
}
