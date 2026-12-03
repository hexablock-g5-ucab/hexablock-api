import type { PlayerNames } from '../../src/application/ports/player-names.port';
import type { UserRepository } from '../../src/application/ports/user-repository.port';

/** In-memory PlayerNames: reads display names from a user repository fake. */
export class InMemoryPlayerNames implements PlayerNames {
  constructor(private readonly users: Pick<UserRepository, 'findById'>) {}

  async displayNamesOf(
    userIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    const names = new Map<string, string>();
    for (const userId of new Set(userIds)) {
      const user = await this.users.findById(userId);
      if (user) names.set(userId, user.displayName);
    }
    return names;
  }
}
