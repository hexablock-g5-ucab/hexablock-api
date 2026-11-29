import { FakePasswordHasher } from '../../../../test/helpers/fake-password-hasher';
import { InMemoryUserRepository } from '../../../../test/helpers/in-memory-user-repository';
import { EmailAlreadyRegisteredError } from '../../errors/email-already-registered.error';
import { InvalidAccountInputError } from '../../errors/invalid-account-input.error';
import {
  RegisterUserUseCase,
  type RegisterUserInput,
} from './register-user.use-case';

describe('UC-104 Register, log in and read the player profile', () => {
  describe('RegisterUserUseCase', () => {
    let users: InMemoryUserRepository;
    let hasher: FakePasswordHasher;
    let useCase: RegisterUserUseCase;

    const input: RegisterUserInput = {
      email: 'ana@example.com',
      password: 'correct horse battery',
      displayName: 'Ana',
    };

    beforeEach(() => {
      users = new InMemoryUserRepository();
      hasher = new FakePasswordHasher();
      useCase = new RegisterUserUseCase(users, hasher);
    });

    // Main flow: register
    it('should_return_player_profile_when_registration_is_valid', async () => {
      // Act
      const profile = await useCase.execute(input);

      // Assert
      expect(profile).toEqual({
        id: 'user-1',
        email: 'ana@example.com',
        displayName: 'Ana',
        role: 'PLAYER',
      });
    });

    // BR-104-1
    it('should_store_normalized_email_when_email_has_spaces_and_upper_case', async () => {
      // Act
      const profile = await useCase.execute({
        ...input,
        email: '  Ana@Example.COM ',
      });

      // Assert
      expect(profile.email).toBe('ana@example.com');
      expect(users.stored[0].user.email).toBe('ana@example.com');
    });

    // BR-104-2
    it('should_assign_player_role_when_input_tries_to_set_admin_role', async () => {
      // Arrange
      const withRole = { ...input, role: 'ADMIN' } as RegisterUserInput;

      // Act
      const profile = await useCase.execute(withRole);

      // Assert
      expect(profile.role).toBe('PLAYER');
      expect(users.stored[0].user.role).toBe('PLAYER');
    });

    // A2
    it('should_throw_EmailAlreadyRegisteredError_when_email_is_taken', async () => {
      // Arrange
      await useCase.execute(input);

      // Act
      const act = useCase.execute({ ...input, displayName: 'Other' });

      // Assert
      await expect(act).rejects.toThrow(EmailAlreadyRegisteredError);
      expect(users.stored).toHaveLength(1);
    });

    // A2, BR-104-1
    it('should_throw_EmailAlreadyRegisteredError_when_email_differs_only_in_case_and_spaces', async () => {
      // Arrange
      await useCase.execute(input);

      // Act
      const act = useCase.execute({ ...input, email: ' ANA@example.Com  ' });

      // Assert
      await expect(act).rejects.toThrow(EmailAlreadyRegisteredError);
      expect(users.stored).toHaveLength(1);
    });

    // A2
    it('should_not_hash_password_when_email_is_taken', async () => {
      // Arrange
      await useCase.execute(input);
      hasher.hashCalls.length = 0;

      // Act
      const act = useCase.execute(input);

      // Assert
      await expect(act).rejects.toThrow(EmailAlreadyRegisteredError);
      expect(hasher.hashCalls).toHaveLength(0);
    });

    // BR-104-3
    it('should_store_hash_instead_of_plain_password_when_registering', async () => {
      // Act
      await useCase.execute(input);

      // Assert
      const [row] = users.stored;
      expect(hasher.hashCalls).toEqual([input.password]);
      expect(row.passwordHash).toBe('fake-hash-1');
      expect(row.passwordHash).not.toContain(input.password);
    });

    // BR-104-3, BR-104-7
    it('should_return_only_profile_fields_when_registering', async () => {
      // Act
      const profile = await useCase.execute(input);

      // Assert
      expect(Object.keys(profile).sort()).toEqual([
        'displayName',
        'email',
        'id',
        'role',
      ]);
      const values = JSON.stringify(profile);
      expect(values).not.toContain(input.password);
      expect(values).not.toContain(users.stored[0].passwordHash);
    });

    async function expectRejectedInput(act: Promise<unknown>, field: string) {
      await expect(act).rejects.toBeInstanceOf(InvalidAccountInputError);
      await expect(act).rejects.toMatchObject({ field });
      expect(users.stored).toHaveLength(0);
      expect(hasher.hashCalls).toHaveLength(0);
    }

    // BR-104-5
    it('should_trim_display_name_when_it_has_surrounding_spaces', async () => {
      // Act
      const profile = await useCase.execute({
        ...input,
        displayName: '  Ana  ',
      });

      // Assert
      expect(profile.displayName).toBe('Ana');
      expect(users.stored[0].user.displayName).toBe('Ana');
    });

    // A1, BR-104-5
    it.each([
      ['empty', ''],
      ['only_spaces', '   '],
      ['only_tabs_and_newlines', '\t\n'],
    ])(
      'should_reject_registration_when_display_name_is_%s',
      async (_case, displayName) => {
        // Act
        const act = useCase.execute({ ...input, displayName });

        // Assert
        await expectRejectedInput(act, 'displayName');
      },
    );

    // A1, BR-104-6
    it.each([
      ['empty', ''],
      ['only_spaces', '   '],
    ])('should_reject_registration_when_email_is_%s', async (_case, email) => {
      // Act
      const act = useCase.execute({ ...input, email });

      // Assert
      await expectRejectedInput(act, 'email');
    });

    // A1, BR-104-6
    it('should_reject_registration_when_password_is_empty', async () => {
      // Act
      const act = useCase.execute({ ...input, password: '' });

      // Assert
      await expectRejectedInput(act, 'password');
    });

    // BR-104-6
    it('should_keep_password_unchanged_when_it_is_only_spaces', async () => {
      // Arrange
      const spaces = ' '.repeat(8);

      // Act
      await useCase.execute({ ...input, password: spaces });

      // Assert
      expect(hasher.hashCalls).toEqual([spaces]);
    });

    // A2, BR-104-1
    it('should_register_only_one_account_when_same_email_registers_concurrently', async () => {
      // Act
      const results = await Promise.allSettled([
        useCase.execute(input),
        useCase.execute({ ...input, email: ' ANA@Example.com ' }),
      ]);

      // Assert
      expect(results.map((result) => result.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      const rejected = results.find((result) => result.status === 'rejected');
      expect(rejected?.reason).toBeInstanceOf(EmailAlreadyRegisteredError);
      expect(users.stored).toHaveLength(1);
      // Both passed the lookup, so it was the repository that settled the race.
      expect(hasher.hashCalls).toHaveLength(2);
    });
  });
});
