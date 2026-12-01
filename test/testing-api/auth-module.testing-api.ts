import { Test, type TestingModule } from '@nestjs/testing';
import { PASSWORD_HASHER } from '../../src/application/ports/password-hasher.port';
import {
  TOKEN_SERVICE,
  type TokenService,
} from '../../src/application/ports/token-service.port';
import { Role } from '../../src/domain/users/user';
import { AuthModule } from '../../src/modules/auth.module';
import { FakePasswordHasher } from '../helpers/fake-password-hasher';

/** The variables startup reads; only these are changed and restored. */
const VARIABLES = [
  'DATABASE_URL',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'NODE_ENV',
] as const;
type Variable = (typeof VARIABLES)[number];

const VALID_ENVIRONMENT: Record<Variable, string | undefined> = {
  DATABASE_URL: 'postgresql://unit:unit@localhost:5432/never-connected',
  JWT_SECRET: 's'.repeat(32),
  JWT_EXPIRES_IN: '1h',
  NODE_ENV: 'test',
};

/**
 * Starts the real AuthModule against a chosen environment. Nothing connects
 * to a database; bcrypt is replaced by a fake so startup stays fast.
 */
export class AuthModuleTestAPI {
  private readonly environment = { ...VALID_ENVIRONMENT };
  private moduleRef?: TestingModule;
  private startupError?: Error;

  givenTheEnvironmentLacks(variable: Variable): this {
    this.environment[variable] = undefined;
    return this;
  }

  givenAShortSecretInProduction(): this {
    this.environment.JWT_SECRET = 'q'.repeat(31);
    this.environment.NODE_ENV = 'production';
    return this;
  }

  async whenTheModuleStarts(): Promise<this> {
    const saved = VARIABLES.map((name) => [name, process.env[name]] as const);
    try {
      for (const name of VARIABLES) setVariable(name, this.environment[name]);
      this.moduleRef = await Test.createTestingModule({
        imports: [AuthModule],
      })
        .overrideProvider(PASSWORD_HASHER)
        .useValue(new FakePasswordHasher())
        .compile();
    } catch (error) {
      this.startupError = error as Error;
    } finally {
      for (const [name, value] of saved) setVariable(name, value);
    }
    return this;
  }

  async stop(): Promise<void> {
    await this.moduleRef?.close();
  }

  thenStartupFailsNaming(message: string): this {
    expect(this.startupError?.message).toContain(message);
    return this;
  }

  /** Startup succeeded and the token service signs tokens it accepts back. */
  async thenTheTokenServiceWorks(): Promise<this> {
    expect(this.startupError).toBeUndefined();
    const tokens = this.moduleRef!.get<TokenService>(TOKEN_SERVICE);
    const claims = { sub: 'user-1', role: Role.PLAYER };
    const token = await tokens.sign(claims);
    expect(await tokens.verify(token)).toEqual(claims);
    return this;
  }
}

function setVariable(name: Variable, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
