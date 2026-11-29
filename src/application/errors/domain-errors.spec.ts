import { DomainError } from '../../domain/errors/domain.error';
import { EmailAlreadyRegisteredError } from './email-already-registered.error';
import { InvalidAccountInputError } from './invalid-account-input.error';
import { InvalidCredentialsError } from './invalid-credentials.error';
import { UserNotFoundError } from './user-not-found.error';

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
