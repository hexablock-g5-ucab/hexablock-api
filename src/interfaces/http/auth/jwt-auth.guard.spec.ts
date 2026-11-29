import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Role } from '../../../domain/users/user';
import { FakeTokenService } from '../../../../test/helpers/fake-token-service';
import type { AuthenticatedRequest } from './authenticated-user';
import { JwtAuthGuard } from './jwt-auth.guard';

function contextWith(authorization?: string) {
  const request = {
    headers: authorization === undefined ? {} : { authorization },
  } as AuthenticatedRequest;
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

describe('UC-104 Register, log in and read the player profile', () => {
  describe('JwtAuthGuard', () => {
    // BR-104-8: the account comes from the verified token.
    it.each(['Bearer', 'bearer'])(
      'should_attach_account_from_token_when_scheme_is_%s',
      async (scheme) => {
        // Arrange
        const tokens = new FakeTokenService();
        const token = await tokens.sign({ sub: 'user-1', role: Role.ADMIN });
        const { context, request } = contextWith(`${scheme} ${token}`);

        // Act
        const allowed = await new JwtAuthGuard(tokens).canActivate(context);

        // Assert
        expect(allowed).toBe(true);
        expect(request.user).toEqual({ userId: 'user-1', role: Role.ADMIN });
      },
    );

    // A4: only the Bearer scheme carries an access token.
    it('should_reject_request_when_a_valid_token_is_sent_with_another_scheme', async () => {
      // Arrange
      const tokens = new FakeTokenService();
      const token = await tokens.sign({ sub: 'user-1', role: Role.PLAYER });
      const { context } = contextWith(`Basic ${token}`);

      // Act
      const result = new JwtAuthGuard(tokens).canActivate(context);

      // Assert
      await expect(result).rejects.toThrow(UnauthorizedException);
    });

    // A4
    it.each([
      ['the header is missing', undefined],
      ['the header is empty', ''],
      ['the scheme is not Bearer', 'Basic dXNlcjpwYXNz'],
      ['the token is missing', 'Bearer '],
      ['the token is not valid', 'Bearer forged-token'],
    ])('should_reject_request_when_%s', async (_case, authorization) => {
      // Arrange
      const { context } = contextWith(authorization);

      // Act
      const result = new JwtAuthGuard(new FakeTokenService()).canActivate(
        context,
      );

      // Assert
      await expect(result).rejects.toThrow(
        new UnauthorizedException('Missing, invalid or expired access token.'),
      );
    });
  });
});
