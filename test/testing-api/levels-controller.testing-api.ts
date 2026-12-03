import { GetLevelsUseCase } from '../../src/application/use-cases/levels/get-levels.use-case';
import { UpsertLevelUseCase } from '../../src/application/use-cases/levels/upsert-level.use-case';
import type { GameId } from '../../src/domain/games/supported-games';
import type { ILevelSpecValidator } from '../../src/domain/levels/level-spec-validator';
import { SortLevelSpecValidator } from '../../src/domain/levels/sort-level-spec.validator';
import { LevelsController } from '../../src/interfaces/http/levels/levels.controller';
import type {
  LevelDefinitionResponseDto,
  UpsertLevelRequestDto,
} from '../../src/interfaces/http/levels/levels.dto';
import { InMemoryLevelRepository } from '../helpers/in-memory-level-repository';
import { LevelDefinitionMother } from '../mothers/level-definition.mother';

/**
 * UC-103 at the HTTP boundary, without Nest: the controller runs on the real
 * use cases, an in-memory repository and the Sort validator. The guards, the
 * pipes and validation are covered by the e2e suite.
 */
export class LevelsControllerTestAPI {
  private readonly levels = new InMemoryLevelRepository();
  private readonly controller: LevelsController;
  private published?: LevelDefinitionResponseDto;
  private list?: LevelDefinitionResponseDto[];

  constructor() {
    const validators = new Map<GameId, ILevelSpecValidator>([
      ['hexa-sort', new SortLevelSpecValidator()],
    ]);
    this.controller = new LevelsController(
      new GetLevelsUseCase(this.levels, validators),
      new UpsertLevelUseCase(this.levels, validators),
    );
  }

  givenSortLevelsStoredOutOfOrder(): this {
    this.levels.seed(...LevelDefinitionMother.storedSortLevelsOutOfOrder());
    return this;
  }

  givenASortLevelStoredWithoutDifficulty(): this {
    this.levels.seed(
      LevelDefinitionMother.publishedSortLevelWithoutDifficulty(),
    );
    return this;
  }

  async whenSomeoneReads(gameId: GameId): Promise<this> {
    this.list = await this.controller.list(gameId);
    return this;
  }

  async whenTheAdminPublishes(
    gameId: GameId,
    levelId: string,
    body: UpsertLevelRequestDto,
  ): Promise<this> {
    this.published = await this.controller.upsert(gameId, levelId, body);
    return this;
  }

  thenThePublishAnswerIs(expected: LevelDefinitionResponseDto): this {
    expect(this.published).toEqual(expected);
    return this;
  }

  thenTheListIs(expected: LevelDefinitionResponseDto[]): this {
    expect(this.list).toEqual(expected);
    return this;
  }

  /** The level is stored under the path's ids at `version`. */
  thenTheLevelIsStoredUnder(
    gameId: GameId,
    levelId: string,
    version: number,
  ): this {
    expect(this.levels.stored(gameId, levelId)).toMatchObject({
      gameId,
      levelId,
      version,
    });
    return this;
  }

  /** The schema has no null difficulty: the field is left out, not null. */
  thenTheListedLevelHasNoDifficultyField(): this {
    expect(this.list).toHaveLength(1);
    expect(this.list?.[0]).not.toHaveProperty('difficulty');
    return this;
  }
}
