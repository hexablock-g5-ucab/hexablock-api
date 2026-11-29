import { Role } from '../../../domain/users/user';
import { toUserProfile } from './user-profile';

describe('UC-104 Register, log in and read the player profile', () => {
  describe('toUserProfile', () => {
    // BR-104-7
    it('should_return_only_profile_fields_when_user_has_extra_fields', () => {
      // Arrange: as an adapter might hand over a whole database row.
      const row = {
        id: 'user-1',
        email: 'ana@example.com',
        displayName: 'Ana',
        role: Role.PLAYER,
        passwordHash: 'stored-hash',
        createdAt: new Date(0),
      };

      // Act
      const profile = toUserProfile(row);

      // Assert
      expect(profile).toStrictEqual({
        id: 'user-1',
        email: 'ana@example.com',
        displayName: 'Ana',
        role: 'PLAYER',
      });
    });
  });
});
