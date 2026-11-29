import {
  type ArgumentsHost,
  BadRequestException,
  Logger,
  NotImplementedException,
  UnauthorizedException,
} from '@nestjs/common';
import { EmailAlreadyRegisteredError } from '../../../application/errors/email-already-registered.error';
import { InvalidAccountInputError } from '../../../application/errors/invalid-account-input.error';
import { InvalidCredentialsError } from '../../../application/errors/invalid-credentials.error';
import {
  DomainError,
  type DomainErrorKind,
} from '../../../domain/errors/domain.error';
import { PROBLEM_JSON, ProblemDetailsFilter } from './problem-details.filter';

function createHost(path: string) {
  const response = {
    status: jest.fn().mockReturnThis(),
    setHeader: jest.fn().mockReturnThis(),
    type: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ path }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('ProblemDetailsFilter', () => {
  const filter = new ProblemDetailsFilter();

  it('should_write_problem_json_when_an_http_exception_is_thrown', () => {
    // Arrange
    const { host, response } = createHost('/me');

    // Act
    filter.catch(new NotImplementedException(), host);

    // Assert
    expect(response.status).toHaveBeenCalledWith(501);
    expect(response.type).toHaveBeenCalledWith(PROBLEM_JSON);
    expect(response.json).toHaveBeenCalledWith({
      type: 'about:blank',
      title: 'Not Implemented',
      status: 501,
      detail: 'Not Implemented',
      instance: '/me',
    });
  });

  it('should_join_messages_in_detail_when_validation_returns_several', () => {
    // Arrange
    const { host, response } = createHost('/auth/login');
    const exception = new BadRequestException([
      'email must be an email',
      'password should not be empty',
    ]);

    // Act
    filter.catch(exception, host);

    // Assert
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 400,
        detail: 'email must be an email; password should not be empty',
      }),
    );
  });

  it('should_not_echo_the_body_when_json_is_malformed', () => {
    // Arrange: how the Express adapter wraps a body-parser SyntaxError
    const { host, response } = createHost('/auth/login');
    const cause = new SyntaxError('Unexpected token, "{"password": hunter2"');
    const exception = new BadRequestException(cause.message, { cause });

    // Act
    filter.catch(exception, host);

    // Assert
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 400,
        detail: 'Request body is not valid JSON.',
      }),
    );
  });

  it('should_hide_internal_details_when_an_unknown_error_is_thrown', () => {
    // Arrange
    const { host, response } = createHost('/progress/hexa-sort');
    const logSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    // Act
    filter.catch(new Error('connection to db-internal:5432 refused'), host);

    // Assert
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: '/progress/hexa-sort',
    });
    logSpy.mockRestore();
  });

  describe('UC-104 domain errors', () => {
    /** A domain error of each kind, built here because no account error is `not_found`. */
    function domainError(kind: DomainErrorKind, message: string): DomainError {
      return new (class extends DomainError {
        readonly kind = kind;
      })(message);
    }

    // A1, A2, A3, A5 and the categories of the validation contract
    it.each([
      ['invalid_input', 400, 'Bad Request'],
      ['conflict', 409, 'Conflict'],
      ['unauthenticated', 401, 'Unauthorized'],
      ['not_found', 404, 'Not Found'],
    ] as const)(
      'should_answer_with_problem_json_when_a_domain_error_is_%s',
      (kind, status, title) => {
        // Arrange
        const { host, response } = createHost('/auth/register');

        // Act
        filter.catch(domainError(kind, 'Safe message.'), host);

        // Assert
        expect(response.status).toHaveBeenCalledWith(status);
        expect(response.type).toHaveBeenCalledWith(PROBLEM_JSON);
        expect(response.json).toHaveBeenCalledWith({
          type: 'about:blank',
          title,
          status,
          detail: 'Safe message.',
          instance: '/auth/register',
        });
      },
    );

    // A1: the detail names the field, never the submitted value.
    it('should_use_the_domain_message_as_detail_when_input_is_invalid', () => {
      // Arrange
      const { host, response } = createHost('/auth/login');

      // Act
      filter.catch(new InvalidAccountInputError('password'), host);

      // Assert
      expect(response.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 400,
          detail: 'The password is required.',
        }),
      );
    });

    // A3, A4, A5 (RFC 9110: every 401 names its authentication scheme)
    it.each([
      ['a domain error', new InvalidCredentialsError()],
      ['a guard rejection', new UnauthorizedException()],
    ])(
      'should_send_www_authenticate_bearer_when_401_comes_from_%s',
      (_case, exception) => {
        // Arrange
        const { host, response } = createHost('/me');

        // Act
        filter.catch(exception, host);

        // Assert
        expect(response.status).toHaveBeenCalledWith(401);
        expect(response.setHeader).toHaveBeenCalledWith(
          'WWW-Authenticate',
          'Bearer',
        );
      },
    );

    it.each([
      ['a conflict', new EmailAlreadyRegisteredError()],
      ['a bad request', new BadRequestException()],
    ])(
      'should_not_send_www_authenticate_when_the_error_is_%s',
      (_case, exception) => {
        // Arrange
        const { host, response } = createHost('/auth/register');

        // Act
        filter.catch(exception, host);

        // Assert
        expect(response.setHeader).not.toHaveBeenCalled();
      },
    );

    // Expected client errors are not server failures.
    it('should_not_log_an_error_when_a_domain_error_is_thrown', () => {
      // Arrange
      const { host } = createHost('/auth/register');
      const logSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      // Act
      filter.catch(new EmailAlreadyRegisteredError(), host);

      // Assert
      expect(logSpy).not.toHaveBeenCalled();
      logSpy.mockRestore();
    });
  });
});
