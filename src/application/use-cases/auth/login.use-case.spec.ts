import { FakePasswordHasher } from '../../../../test/helpers/fake-password-hasher';
import { FakeTokenService } from '../../../../test/helpers/fake-token-service';
import { InMemoryUserRepository } from '../../../../test/helpers/in-memory-user-repository';
import { Role } from '../../../domain/users/user';
import { InvalidAccountInputError } from '../../errors/invalid-account-input.error';
import { InvalidCredentialsError } from '../../errors/invalid-credentials.error';
import { LoginUseCase } from './login.use-case';

describe('UC-104 Register, log in and read the player profile', () => {
  describe('LoginUseCase', () => {
    const email = 'ana@example.com';
    const password = 'correct horse battery';

    let users: InMemoryUserRepository;
    let hasher: FakePasswordHasher;
    let tokens: FakeTokenService;
    let useCase: LoginUseCase;
    let storedHash: string;

    beforeEach(async () => {
      users = new InMemoryUserRepository();
      hasher = new FakePasswordHasher();
      tokens = new FakeTokenService();
      useCase = new LoginUseCase(users, hasher, tokens);

      storedHash = await hasher.hash(password);
      await users.create({
        email,
        passwordHash: storedHash,
        displayName: 'Ana',
        role: Role.PLAYER,
      });
      hasher.hashCalls.length = 0;
    });

    async function captureError(promise: Promise<unknown>): Promise<Error> {
      try {
        await promise;
      } catch (error) {
        return error as Error;
      }
      throw new Error('Expected the login to fail');
    }

    // Main flow: log in
    it('should_return_access_token_when_credentials_are_valid', async () => {
      // Act
      const result = await useCase.execute({ email, password });

      // Assert
      expect(result).toEqual({ accessToken: 'token:user-1:PLAYER' });
      expect(tokens.signed).toEqual([{ sub: 'user-1', role: 'PLAYER' }]);
    });

    // BR-104-1
    it('should_return_access_token_when_email_differs_in_case_and_spaces', async () => {
      // Act
      const result = await useCase.execute({
        email: '  ANA@Example.com ',
        password,
      });

      // Assert
      expect(result.accessToken).toBe('token:user-1:PLAYER');
    });

    // A3
    it('should_throw_InvalidCredentialsError_when_email_is_unknown', async () => {
      // Act
      const act = useCase.execute({ email: 'nobody@example.com', password });

      // Assert
      await expect(act).rejects.toThrow(InvalidCredentialsError);
      expect(tokens.signed).toHaveLength(0);
    });

    // A3
    it('should_throw_InvalidCredentialsError_when_password_is_wrong', async () => {
      // Act
      const act = useCase.execute({ email, password: 'wrong password' });

      // Assert
      await expect(act).rejects.toThrow(InvalidCredentialsError);
      expect(tokens.signed).toHaveLength(0);
    });

    // A3, BR-104-4
    it('should_throw_identical_error_when_email_is_unknown_or_password_is_wrong', async () => {
      // Act
      const unknownEmail = await captureError(
        useCase.execute({ email: 'nobody@example.com', password }),
      );
      const wrongPassword = await captureError(
        useCase.execute({ email, password: 'wrong password' }),
      );

      // Assert
      expect(unknownEmail).toBeInstanceOf(InvalidCredentialsError);
      expect(wrongPassword).toBeInstanceOf(InvalidCredentialsError);
      expect(unknownEmail.name).toBe(wrongPassword.name);
      expect(unknownEmail.message).toBe(wrongPassword.message);
    });

    // BR-104-4
    it('should_verify_once_without_a_hash_when_email_is_unknown', async () => {
      // Act
      const act = useCase.execute({ email: 'nobody@example.com', password });

      // Assert
      await expect(act).rejects.toThrow(InvalidCredentialsError);
      expect(hasher.hashCalls).toHaveLength(0);
      expect(hasher.verifyCalls).toEqual([{ plain: password, hash: null }]);
    });

    // BR-104-4
    it('should_verify_once_when_password_is_wrong', async () => {
      // Act
      const act = useCase.execute({ email, password: 'wrong password' });

      // Assert
      await expect(act).rejects.toThrow(InvalidCredentialsError);
      expect(hasher.hashCalls).toHaveLength(0);
      expect(hasher.verifyCalls).toEqual([
        { plain: 'wrong password', hash: storedHash },
      ]);
    });

    // Main flow: log in
    it('should_sign_admin_role_when_admin_logs_in', async () => {
      // Arrange
      const admin = await users.create({
        email: 'admin@example.com',
        passwordHash: await hasher.hash('admin password'),
        displayName: 'Admin',
        role: Role.ADMIN,
      });

      // Act
      const result = await useCase.execute({
        email: 'admin@example.com',
        password: 'admin password',
      });

      // Assert
      expect(tokens.signed).toEqual([{ sub: admin.id, role: 'ADMIN' }]);
      expect(result.accessToken).toBe(`token:${admin.id}:ADMIN`);
    });

    async function expectRejectedInput(act: Promise<unknown>, field: string) {
      await expect(act).rejects.toBeInstanceOf(InvalidAccountInputError);
      await expect(act).rejects.toMatchObject({ field });
      expect(hasher.verifyCalls).toHaveLength(0);
      expect(tokens.signed).toHaveLength(0);
    }

    // A1, BR-104-6
    it.each([
      ['empty', ''],
      ['only_spaces', '   '],
    ])('should_reject_login_when_email_is_%s', async (_case, blank) => {
      // Act
      const act = useCase.execute({ email: blank, password });

      // Assert
      await expectRejectedInput(act, 'email');
    });

    // A1, BR-104-6
    it('should_reject_login_when_password_is_empty', async () => {
      // Act
      const act = useCase.execute({ email, password: '' });

      // Assert
      await expectRejectedInput(act, 'password');
    });
  });
});
