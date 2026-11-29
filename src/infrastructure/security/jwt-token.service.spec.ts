import { JwtService } from '@nestjs/jwt';
import { Role } from '../../domain/users/user';
import { JwtTokenService } from './jwt-token.service';

const CONFIG = { secret: 'unit-test-secret', expiresIn: '1h' };
const NOW = new Date('2026-11-29T10:00:00.000Z');
const ONE_HOUR_MS = 60 * 60 * 1000;

function base64Url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** Tokens a client could send that this service must not accept. */
const raw = new JwtService({ secret: CONFIG.secret });
const UNACCEPTABLE_TOKENS: Array<[string, () => Promise<string>]> = [
  [
    'signed_with_another_secret',
    () =>
      new JwtTokenService({ ...CONFIG, secret: 'another-secret' }).sign({
        sub: 'user-1',
        role: Role.PLAYER,
      }),
  ],
  ['malformed', () => Promise.resolve('not-a-jwt')],
  [
    'unsigned_with_alg_none',
    () =>
      Promise.resolve(
        `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({ sub: 'user-1', role: 'ADMIN' })}.`,
      ),
  ],
  [
    'signed_with_another_algorithm',
    () =>
      raw.signAsync(
        { sub: 'user-1', role: Role.PLAYER },
        { algorithm: 'HS512' },
      ),
  ],
  ['without_sub', () => raw.signAsync({ role: Role.PLAYER })],
  ['with_blank_sub', () => raw.signAsync({ sub: '', role: Role.PLAYER })],
  ['with_unknown_role', () => raw.signAsync({ sub: 'user-1', role: 'ROOT' })],
];

describe('UC-104 Register, log in and read the player profile', () => {
  describe('JwtTokenService', () => {
    const service = new JwtTokenService(CONFIG);

    beforeEach(() => {
      // Only the clock is fixed: signing relies on real ticks and immediates.
      jest.useFakeTimers({
        now: NOW,
        doNotFake: [
          'nextTick',
          'queueMicrotask',
          'setImmediate',
          'clearImmediate',
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
        ],
      });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    // Log in step 4: the token identifies the account and its role.
    it('should_identify_account_and_role_when_reading_a_signed_token', async () => {
      // Arrange
      const token = await service.sign({ sub: 'user-1', role: Role.ADMIN });

      // Act
      const claims = await service.verify(token);

      // Assert
      expect(claims).toEqual({ sub: 'user-1', role: Role.ADMIN });
    });

    it('should_accept_token_when_its_lifetime_has_not_passed', async () => {
      // Arrange
      const token = await service.sign({ sub: 'user-1', role: Role.PLAYER });
      jest.setSystemTime(NOW.getTime() + ONE_HOUR_MS - 1000);

      // Act
      const claims = await service.verify(token);

      // Assert
      expect(claims).toEqual({ sub: 'user-1', role: Role.PLAYER });
    });

    // A4: expired token
    it('should_reject_token_when_its_lifetime_has_passed', async () => {
      // Arrange
      const token = await service.sign({ sub: 'user-1', role: Role.PLAYER });
      jest.setSystemTime(NOW.getTime() + ONE_HOUR_MS);

      // Act
      const claims = await service.verify(token);

      // Assert
      expect(claims).toBeNull();
    });

    // A4, BR-104-8
    it.each(UNACCEPTABLE_TOKENS)(
      'should_reject_token_when_it_is_%s',
      async (_case, makeToken) => {
        // Arrange
        const token = await makeToken();

        // Act
        const claims = await service.verify(token);

        // Assert
        expect(claims).toBeNull();
      },
    );
  });
});
