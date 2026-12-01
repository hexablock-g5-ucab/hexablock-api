import { LoggingUseCase } from '../application/aspects/logging.use-case';
import type { UseCase } from '../application/use-cases/use-case';
import { NestLogAdapter } from '../infrastructure/logging/nest-log.adapter';

/**
 * The one place that applies the logging aspect to a use case. `name` is a
 * fixed operation name, never player data.
 */
export function withLogging<I, O>(
  useCase: UseCase<I, O>,
  name: string,
): UseCase<I, O> {
  return new LoggingUseCase(useCase, name, new NestLogAdapter());
}
