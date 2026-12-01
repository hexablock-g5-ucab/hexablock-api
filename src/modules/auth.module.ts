import { Module } from '@nestjs/common';
import { LoggingUseCase } from '../application/aspects/logging.use-case';
import {
  PASSWORD_HASHER,
  type PasswordHasher,
} from '../application/ports/password-hasher.port';
import {
  TOKEN_SERVICE,
  type TokenService,
} from '../application/ports/token-service.port';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../application/ports/user-repository.port';
import {
  LOGIN_USE_CASE,
  READ_PROFILE_USE_CASE,
  REGISTER_USER_USE_CASE,
} from '../application/use-cases/auth/auth-use-case.tokens';
import { LoginUseCase } from '../application/use-cases/auth/login.use-case';
import { ReadProfileUseCase } from '../application/use-cases/auth/read-profile.use-case';
import { RegisterUserUseCase } from '../application/use-cases/auth/register-user.use-case';
import type { UseCase } from '../application/use-cases/use-case';
import { NestLogAdapter } from '../infrastructure/logging/nest-log.adapter';
import { PrismaUserRepository } from '../infrastructure/prisma/prisma-user.repository';
import { BcryptPasswordHasher } from '../infrastructure/security/bcrypt-password-hasher';
import { JwtTokenService } from '../infrastructure/security/jwt-token.service';
import {
  JWT_CONFIG,
  type JwtConfig,
  readJwtConfig,
} from '../infrastructure/security/jwt.config';
import { AuthController } from '../interfaces/http/auth/auth.controller';
import { JwtAuthGuard } from '../interfaces/http/auth/jwt-auth.guard';
import { PrismaModule } from './prisma.module';

/** bcrypt work factor: about 250 ms per hash on current hardware. */
const BCRYPT_COST = 12;

/** The one place that applies the logging aspect to the auth use cases. */
function withLogging<I, O>(useCase: UseCase<I, O>, name: string) {
  return new LoggingUseCase(useCase, name, new NestLogAdapter());
}

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [
    { provide: JWT_CONFIG, useFactory: () => readJwtConfig() },
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    {
      // Async: the dummy hash is ready before the app accepts requests.
      provide: PASSWORD_HASHER,
      useFactory: () => BcryptPasswordHasher.create(BCRYPT_COST),
    },
    {
      provide: TOKEN_SERVICE,
      useFactory: (config: JwtConfig) => new JwtTokenService(config),
      inject: [JWT_CONFIG],
    },
    {
      provide: REGISTER_USER_USE_CASE,
      useFactory: (users: UserRepository, hasher: PasswordHasher) =>
        withLogging(
          new RegisterUserUseCase(users, hasher),
          'RegisterUserUseCase',
        ),
      inject: [USER_REPOSITORY, PASSWORD_HASHER],
    },
    {
      provide: LOGIN_USE_CASE,
      useFactory: (
        users: UserRepository,
        hasher: PasswordHasher,
        tokens: TokenService,
      ) => withLogging(new LoginUseCase(users, hasher, tokens), 'LoginUseCase'),
      inject: [USER_REPOSITORY, PASSWORD_HASHER, TOKEN_SERVICE],
    },
    {
      provide: READ_PROFILE_USE_CASE,
      useFactory: (users: UserRepository) =>
        withLogging(new ReadProfileUseCase(users), 'ReadProfileUseCase'),
      inject: [USER_REPOSITORY],
    },
    JwtAuthGuard,
  ],
  // Other modules protect their routes with the same guard and token service.
  exports: [TOKEN_SERVICE, JwtAuthGuard],
})
export class AuthModule {}
