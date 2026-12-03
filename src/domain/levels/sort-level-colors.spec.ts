import { SortLevelSpecTestAPI } from '../../../test/testing-api/sort-level-spec.testing-api';

describe('UC-103 Read and publish level definitions (Sort colours and seed)', () => {
  // BR-103-2: the colours goal of the app's sort-010
  it('should_accept_the_spec_when_the_goal_requires_only_listed_colors', () => {
    // Arrange
    const api =
      new SortLevelSpecTestAPI().givenTheColorsGoalOfTheLastBundledLevel();

    // Act
    api.whenTheSpecIsValidated();

    // Assert
    api.thenTheSpecIsAccepted();
  });

  // BR-103-2, boundary: the required colours are exactly the listed ones
  it('should_accept_the_spec_when_the_goal_requires_every_listed_color', () => {
    // Arrange
    const api =
      new SortLevelSpecTestAPI().givenAGoalRequiringEveryListedColor();

    // Act
    api.whenTheSpecIsValidated();

    // Assert
    api.thenTheSpecIsAccepted();
  });

  // BR-103-2, A2: a goal colour must be one the level lists
  it('should_reject_the_spec_without_echoing_it_when_the_goal_requires_an_unlisted_color', () => {
    // Arrange
    const api = new SortLevelSpecTestAPI().givenAGoalRequiringAnUnlistedColor();

    // Act
    api.whenTheSpecIsValidated();

    // Assert
    api
      .thenTheSpecIsRejectedNaming('spec.goal.required')
      .thenTheMessageDoesNotEchoTheColor();
  });

  // BR-103-2: a tile colour is not enough, the level must list it
  it('should_reject_the_spec_when_the_goal_requires_a_palette_color_the_level_does_not_list', () => {
    // Arrange
    const api =
      new SortLevelSpecTestAPI().givenAGoalRequiringAPaletteColorThatIsNotListed();

    // Act
    api.whenTheSpecIsValidated();

    // Assert
    api.thenTheSpecIsRejectedNaming('spec.goal.required');
  });

  // BR-103-2: each colour is listed once
  it('should_reject_the_spec_when_a_color_is_listed_twice', () => {
    // Arrange
    const api = new SortLevelSpecTestAPI().givenAColorListedTwice();

    // Act
    api.whenTheSpecIsValidated();

    // Assert
    api.thenTheSpecIsRejectedNaming('spec.colors');
  });

  // BR-103-2: only the engine's tile colours are playable
  it('should_reject_the_spec_when_a_color_is_outside_the_tile_palette', () => {
    // Arrange
    const api = new SortLevelSpecTestAPI().givenAColorOutsideTheTilePalette();

    // Act
    api.whenTheSpecIsValidated();

    // Assert
    api.thenTheSpecIsRejectedNaming('spec.colors');
  });

  // BR-103-2, boundary: every tile colour at once
  it('should_accept_the_spec_when_it_lists_the_whole_tile_palette', () => {
    // Arrange
    const api = new SortLevelSpecTestAPI().givenTheWholeTilePalette();

    // Act
    api.whenTheSpecIsValidated();

    // Assert
    api.thenTheSpecIsAccepted();
  });

  // BR-103-2: the seed survives JSON in the Dart client as an int
  it.each([Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER])(
    'should_accept_the_spec_when_the_seed_is_the_safe_integer_%s',
    (seed) => {
      // Arrange
      const api = new SortLevelSpecTestAPI().givenTheSeed(seed);

      // Act
      api.whenTheSpecIsValidated();

      // Assert
      api.thenTheSpecIsAccepted();
    },
  );

  // BR-103-2, boundary: integers beyond 2^53 lose precision and 1e21 serialises as 1e+21
  it.each([Number.MAX_SAFE_INTEGER + 1, 1e21])(
    'should_reject_the_spec_when_the_seed_is_the_unsafe_integer_%s',
    (seed) => {
      // Arrange
      const api = new SortLevelSpecTestAPI().givenTheSeed(seed);

      // Act
      api.whenTheSpecIsValidated();

      // Assert
      api.thenTheSpecIsRejectedNaming('spec.seed');
    },
  );
});
