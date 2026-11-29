import { SystemClock } from './system-clock';

const STARTED = new Date('2026-11-29T10:00:00.000Z');
const LATER = new Date('2026-11-29T10:05:00.000Z');

describe('UC-102 Submit a score and read the leaderboard of a game', () => {
  describe('SystemClock', () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    // Submit step 3: createdAt is the server time when the score arrives.
    it('should_return_the_current_server_time_when_asked', () => {
      // Arrange: fake timers fix the time; it moves on after construction.
      jest.useFakeTimers({ now: STARTED });
      const clock = new SystemClock();
      jest.setSystemTime(LATER);

      // Act
      const now = clock.now();

      // Assert
      expect(now).toEqual(LATER);
    });
  });
});
