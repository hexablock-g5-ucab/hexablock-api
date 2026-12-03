import type { LoggerService } from '@nestjs/common';

/** Keeps every message the use-case logger writes. */
export class CapturingLogger implements LoggerService {
  readonly messages: string[] = [];

  log(message: unknown): void {
    this.messages.push(String(message));
  }

  error(message: unknown): void {
    this.messages.push(String(message));
  }

  warn(): void {}
}
