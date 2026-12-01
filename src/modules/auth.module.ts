import { Module } from '@nestjs/common';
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
import { loadEnv } from '../infrastructure/config/env';
import { PrismaUserRepository } from '../infrastructure/prisma/prisma-user.repository';
import { BcryptPasswordHasher } from '../infrastructure/security/bcrypt-password-hasher';
import { JwtTokenService } from '../infrastructure/security/jwt-token.service';
import { AuthController } from '../interfaces/http/auth/auth.controller';
import { JwtAuthGuard } from '../interfaces/http/auth/jwt-auth.guard';
import { PrismaModule } from './prisma.module';
import { withLogging } from './with-logging';

/** bcrypt work factor: about 250 ms per hash on current hardware. */
const BCRYPT_COST = 12;

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    {
      // Async: the dummy hash is ready before the app accepts requests.
      provide: PASSWORD_HASHER,
      useFactory: () => BcryptPasswordHasher.create(BCRYPT_COST),
    },
    {
      // The same validated environment as main.ts: a missing or blank
      // JWT_SECRET stops startup and the error names only the variable.
      provide: TOKEN_SERVICE,
      useFactory: () => {
        const env = loadEnv();
        return new JwtTokenService({
          secret: env.jwtSecret,
          expiresIn: env.jwtExpiresIn,
        });
      },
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
