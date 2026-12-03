import { DomainError } from '../../domain/errors/domain.error';
import { EmailAlreadyRegisteredError } from './email-already-registered.error';
import { GameWithoutLevelsError } from './game-without-levels.error';
import { InvalidAccountInputError } from './invalid-account-input.error';
import { InvalidCredentialsError } from './invalid-credentials.error';
import { InvalidLeaderboardLimitError } from './invalid-leaderboard-limit.error';
import { UserNotFoundError } from './user-not-found.error';
import {
  InvalidLevelBoardError,
  InvalidLevelSpecError,
} from '../../domain/levels/level-errors';
import { UnsupportedLevelGameError } from './unsupported-level-game.error';
import { UnsupportedSchemaVersionError } from './unsupported-schema-version.error';

describe('UC-104 Register, log in and read the player profile', () => {
  describe('account errors', () => {
    // A1, A2, A3, A5
    it.each([
      [
        'InvalidAccountInputError',
        new InvalidAccountInputError('email'),
        'invalid_input',
      ],
      [
        'EmailAlreadyRegisteredError',
        new EmailAlreadyRegisteredError(),
        'conflict',
      ],
      [
        'InvalidCredentialsError',
        new InvalidCredentialsError(),
        'unauthenticated',
      ],
      ['UserNotFoundError', new UserNotFoundError(), 'unauthenticated'],
    ])(
      'should_be_a_domain_error_with_its_kind_when_%s_is_raised',
      (name, error, kind) => {
        // Assert
        expect(error).toBeInstanceOf(DomainError);
        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe(name);
        expect(error).toHaveProperty('kind', kind);
      },
    );
  });
});

describe('UC-102 Submit a score and read the leaderboard of a game', () => {
  describe('leaderboard errors', () => {
    // BR-102-9, BR-102-10: invalid input, answered with 400
    it.each([
      ['InvalidLeaderboardLimitError', new InvalidLeaderboardLimitError()],
      ['GameWithoutLevelsError', new GameWithoutLevelsError()],
    ])(
      'should_be_an_invalid_input_domain_error_when_%s_is_raised',
      (name, error) => {
        // Assert
        expect(error).toBeInstanceOf(DomainError);
        expect(error.name).toBe(name);
        expect(error).toHaveProperty('kind', 'invalid_input');
      },
    );
  });
});

describe('UC-103 Read and publish level definitions', () => {
  describe('level errors', () => {
    // A1, A2: invalid input, answered with 400 instead of 500
    it.each([
      ['UnsupportedLevelGameError', new UnsupportedLevelGameError()],
      ['UnsupportedSchemaVersionError', new UnsupportedSchemaVersionError()],
      [
        'InvalidLevelBoardError',
        new InvalidLevelBoardError('board must be an object.'),
      ],
      [
        'InvalidLevelSpecError',
        new InvalidLevelSpecError('spec must be an object.'),
      ],
    ])(
      'should_be_an_invalid_input_domain_error_when_%s_is_raised',
      (name, error) => {
        // Assert
        expect(error).toBeInstanceOf(DomainError);
        expect(error.name).toBe(name);
        expect(error).toHaveProperty('kind', 'invalid_input');
      },
    );
  });
});
