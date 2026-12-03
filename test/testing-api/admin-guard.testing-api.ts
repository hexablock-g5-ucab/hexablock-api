import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AdminGuard } from '../../src/interfaces/http/auth/admin.guard';
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from '../../src/interfaces/http/auth/authenticated-user';
import { UserMother } from '../mothers/user.mother';

/**
 * UC-103 A4: AdminGuard on its own, on a request as JwtAuthGuard leaves it.
 * Its place after JwtAuthGuard on the publish route is covered by the e2e
 * suite.
 */
export class AdminGuardTestAPI {
  private user?: AuthenticatedUser;
  private allowed?: boolean;
  private error?: unknown;

  givenTheTokenIdentifiesAnAdmin(): this {
    this.user = UserMother.authenticatedAdmin();
    return this;
  }

  givenTheTokenIdentifiesAPlayer(): this {
    this.user = UserMother.authenticatedPlayer();
    return this;
  }

  /** No guard attached an account: the request has no `user`. */
  givenNoAccountIsAttached(): this {
    this.user = undefined;
    return this;
  }

  whenTheGuardChecksThePublish(): this {
    const request = {
      headers: {},
      user: this.user,
    } as AuthenticatedRequest;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    try {
      this.allowed = new AdminGuard().canActivate(context);
    } catch (error) {
      this.error = error;
    }
    return this;
  }

  thenThePublishIsLetThrough(): this {
    expect(this.error).toBeUndefined();
    expect(this.allowed).toBe(true);
    return this;
  }

  /** 403 problem+json through the filter, with a fixed detail. */
  thenThePublishIsForbidden(): this {
    expect(this.allowed).toBeUndefined();
    expect(this.error).toBeInstanceOf(ForbiddenException);
    expect((this.error as ForbiddenException).message).toBe(
      'Admin role required.',
    );
    return this;
  }

  /** Fails closed with 401, as CurrentUser does without JwtAuthGuard. */
  thenThePublishIsRejectedAsUnauthenticated(): this {
    expect(this.allowed).toBeUndefined();
    expect(this.error).toBeInstanceOf(UnauthorizedException);
    return this;
  }
}
