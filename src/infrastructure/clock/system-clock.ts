import type { Clock } from '../../application/ports/clock.port';

/**
 * The server's clock, the production adapter of the Clock port. It has no
 * constructor dependencies, so the module can bind it with `useClass`.
 */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
