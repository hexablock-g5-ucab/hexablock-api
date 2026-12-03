import { DomainError } from '../../src/domain/errors/domain.error';
import { InvalidLevelSpecError } from '../../src/domain/levels/level-errors';
import { SortLevelSpecValidator } from '../../src/domain/levels/sort-level-spec.validator';
import { LevelDefinitionMother } from '../mothers/level-definition.mother';

/** UC-103 BR-103-2 for Hexa Sort: the domain validator alone. */
export class SortLevelSpecTestAPI {
  private spec?: Record<string, unknown>;
  private error?: unknown;
  private validated = false;

  givenTheColorsGoalOfTheLastBundledLevel(): this {
    this.spec = LevelDefinitionMother.sortColorsGoalSpec();
    return this;
  }

  givenAGoalRequiringEveryListedColor(): this {
    this.spec = LevelDefinitionMother.sortSpecRequiringEveryListedColor();
    return this;
  }

  givenAGoalRequiringAnUnlistedColor(): this {
    this.spec = LevelDefinitionMother.sortSpecWithUnlistedGoalColor();
    return this;
  }

  givenAGoalRequiringAPaletteColorThatIsNotListed(): this {
    this.spec =
      LevelDefinitionMother.sortSpecRequiringAPaletteColorThatIsNotListed();
    return this;
  }

  givenAColorListedTwice(): this {
    this.spec = LevelDefinitionMother.sortSpecWithRepeatedColor();
    return this;
  }

  givenAColorOutsideTheTilePalette(): this {
    this.spec = LevelDefinitionMother.sortSpecWithColorOutsideThePalette();
    return this;
  }

  givenTheWholeTilePalette(): this {
    this.spec = LevelDefinitionMother.sortSpecListingTheWholePalette();
    return this;
  }

  givenTheSeed(seed: number): this {
    this.spec = LevelDefinitionMother.sortSpecWithSeed(seed);
    return this;
  }

  whenTheSpecIsValidated(): this {
    try {
      new SortLevelSpecValidator().validate(this.spec);
      this.validated = true;
    } catch (error) {
      this.error = error;
    }
    return this;
  }

  thenTheSpecIsAccepted(): this {
    expect(this.error).toBeUndefined();
    expect(this.validated).toBe(true);
    return this;
  }

  /** Invalid input (400 through the filter), naming `field`. */
  thenTheSpecIsRejectedNaming(field: string): this {
    expect(this.validated).toBe(false);
    expect(this.error).toBeInstanceOf(InvalidLevelSpecError);
    expect(this.error).toBeInstanceOf(DomainError);
    expect((this.error as DomainError).kind).toBe('invalid_input');
    expect((this.error as Error).message).toContain(field);
    return this;
  }

  /** A2: the detail never echoes the submitted colour. */
  thenTheMessageDoesNotEchoTheColor(): this {
    expect((this.error as Error).message).not.toContain(
      LevelDefinitionMother.unlistedGoalColor(),
    );
    return this;
  }
}
