import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';
import {
  DomainError,
  type DomainErrorKind,
} from '../../../domain/errors/domain.error';
import type { ProblemDetailsDto } from './problem-details.dto';

export const PROBLEM_JSON = 'application/problem+json';

/** HTTP status of each kind of domain error. */
const STATUS_BY_KIND: Record<DomainErrorKind, number> = {
  invalid_input: HttpStatus.BAD_REQUEST,
  conflict: HttpStatus.CONFLICT,
  unauthenticated: HttpStatus.UNAUTHORIZED,
  not_found: HttpStatus.NOT_FOUND,
};

/** Translates every exception into an RFC 9457 `application/problem+json` response. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const status = this.statusOf(exception);
    const title = STATUS_CODES[status] ?? 'Error';

    if (
      !(exception instanceof HttpException) &&
      !(exception instanceof DomainError)
    ) {
      // Unexpected failures stay in the server log; the client gets a generic detail.
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ProblemDetailsDto = {
      type: 'about:blank',
      title,
      status,
      detail: this.detailOf(exception, title),
      instance: request.path,
    };

    if (status === HttpStatus.UNAUTHORIZED) {
      // RFC 9110: a 401 names the scheme the client must authenticate with.
      response.setHeader('WWW-Authenticate', 'Bearer');
    }
    response.status(status).type(PROBLEM_JSON).json(body);
  }

  private statusOf(exception: unknown): number {
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    if (exception instanceof DomainError) {
      return STATUS_BY_KIND[exception.kind];
    }
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private detailOf(exception: unknown, title: string): string {
    if (exception instanceof HttpException) {
      return this.httpDetailOf(exception, title);
    }
    if (exception instanceof DomainError) {
      // Domain messages are written for clients and never carry submitted values.
      return exception.message;
    }
    return 'An unexpected error occurred.';
  }

  /** Nest exceptions carry a string or `{ message: string | string[] }`. */
  private httpDetailOf(exception: HttpException, fallback: string): string {
    // Parser messages quote the raw body or path, which must not be echoed back.
    if (exception.cause instanceof SyntaxError) {
      return 'Request body is not valid JSON.';
    }
    if (exception.cause instanceof URIError) {
      return 'Request path is not correctly encoded.';
    }
    const payload = exception.getResponse();
    if (typeof payload === 'string') {
      return payload;
    }
    const message = (payload as { message?: unknown }).message;
    if (Array.isArray(message)) {
      return message.map(String).join('; ');
    }
    return typeof message === 'string' ? message : fallback;
  }
}
