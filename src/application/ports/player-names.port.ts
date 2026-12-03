export const PLAYER_NAMES = Symbol('PlayerNames');

/**
 * Reads the display name of players (UC-102 read step 5). The leaderboard
 * domain ranks by `userId` only; the HTTP layer names the ranked rows.
 */
export interface PlayerNames {
  /**
   * The display name of each id that has an account, keyed by id. Ids with no
   * account are left out; an empty list gives an empty map.
   */
  displayNamesOf(
    userIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>>;
}
