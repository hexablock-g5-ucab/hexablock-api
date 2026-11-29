import { LoggingUseCase } from './logging.use-case';
import type { LogPort } from '../ports/log.port';

describe('LoggingUseCase', () => {
  it('should_record_only_metadata_when_operation_throws', async () => {
    // Arrange
    const error = new Error('private token');
    const calls: unknown[][] = [];
    const logger: LogPort = {
      record: (...args) => {
        calls.push(args);
      },
    };
    const useCase = new LoggingUseCase(
      {
        execute: async () => {
          throw error;
        },
      },
      'login',
      logger,
    );

    // Act
    const pending = useCase.execute('private password');

    // Assert
    await expect(pending).rejects.toBe(error);
    expect(calls).toEqual([
      ['login', 'started', 0],
      ['login', 'failed', expect.any(Number)],
    ]);
  });

  const unavailableLogger: LogPort = {
    record: () => {
      throw new Error('logger offline');
    },
  };

  it('should_preserve_success_when_logger_throws', async () => {
    // Arrange
    const result = { ok: true };
    const operation = new LoggingUseCase(
      { execute: async () => result },
      'read',
      unavailableLogger,
    );

    // Act
    const pending = operation.execute(null);

    // Assert
    await expect(pending).resolves.toBe(result);
  });

  it('should_preserve_exception_when_logger_throws', async () => {
    // Arrange
    const failure = new Error('unavailable');
    const operation = new LoggingUseCase(
      {
        execute: async () => {
          throw failure;
        },
      },
      'read',
      unavailableLogger,
    );

    // Act
    const pending = operation.execute(null);

    // Assert
    await expect(pending).rejects.toBe(failure);
  });
});
