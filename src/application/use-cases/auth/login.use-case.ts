import { normalizeEmail } from '../../../domain/users/email';
import { InvalidAccountInputError } from '../../errors/invalid-account-input.error';
import { InvalidCredentialsError } from '../../errors/invalid-credentials.error';
import type { PasswordHasher } from '../../ports/password-hasher.port';
import type { TokenService } from '../../ports/token-service.port';
import type { UserRepository } from '../../ports/user-repository.port';
import type { UseCase } from '../use-case';

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginOutput {
  accessToken: string;
}

export class LoginUseCase implements UseCase<LoginInput, LoginOutput> {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async execute(input: LoginInput): Promise<LoginOutput> {
    const email = normalizeEmail(input.email);
    if (!email) {
      throw new InvalidAccountInputError('email');
    }
    if (!input.password) {
      throw new InvalidAccountInputError('password');
    }

    const credentials = await this.users.findCredentialsByEmail(email);

    // One verification whether or not the account exists, so response time does
    // not reveal which emails are registered.
    const valid = await this.hasher.verify(
      input.password,
      credentials?.passwordHash ?? null,
    );
    if (!credentials || !valid) {
      throw new InvalidCredentialsError();
    }

    const { id, role } = credentials.user;
    return { accessToken: await this.tokens.sign({ sub: id, role }) };
  }
}
