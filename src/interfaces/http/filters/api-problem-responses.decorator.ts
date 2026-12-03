import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { STATUS_CODES } from 'node:http';
import { ProblemDetailsDto } from './problem-details.dto';
import { PROBLEM_JSON } from './problem-details.filter';

const DESCRIPTIONS: Record<number, string> = {
  400: 'Invalid gameId, path parameter, query or body',
  401: 'Invalid credentials, or a missing, invalid or expired bearer token (sent with WWW-Authenticate: Bearer)',
  403: 'Authenticated user lacks the required role',
  409: 'Resource already exists',
  501: 'Declared in the API contract but not implemented yet',
};

/** A typical occurrence of each status, as ProblemDetailsFilter writes it. */
const EXAMPLES: Record<
  number,
  Pick<ProblemDetailsDto, 'detail' | 'instance'>
> = {
  400: {
    detail: 'gameId must be one of: hexa-lines, hexa-sort, hexa-merge',
    instance: '/progress/hexa-unknown',
  },
  401: {
    detail: 'Missing, invalid or expired access token.',
    instance: '/progress/hexa-sort',
  },
  403: {
    detail: 'Forbidden resource',
    instance: '/games/hexa-sort/levels/sort-001',
  },
  409: {
    detail: 'The email is already registered.',
    instance: '/auth/register',
  },
  501: {
    detail: 'Not Implemented',
    instance: '/games/hexa-sort/levels',
  },
};

/** The example of `status`: its own status, title and detail, never another's. */
function exampleOf(status: number): ProblemDetailsDto {
  const title = STATUS_CODES[status] ?? 'Error';
  return {
    type: 'about:blank',
    title,
    status,
    ...(EXAMPLES[status] ?? { detail: title, instance: '/' }),
  };
}

/** Documents each error status as an RFC 9457 `application/problem+json` response. */
export const ApiProblemResponses = (...statuses: number[]) =>
  applyDecorators(
    ApiExtraModels(ProblemDetailsDto),
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: DESCRIPTIONS[status] ?? 'Error',
        content: {
          [PROBLEM_JSON]: {
            schema: { $ref: getSchemaPath(ProblemDetailsDto) },
            example: exampleOf(status),
          },
        },
      }),
    ),
  );
