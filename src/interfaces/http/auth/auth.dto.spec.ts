import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginRequestDto, RegisterRequestDto } from './auth.dto';

async function passwordErrors(password: string) {
  const dto = plainToInstance(RegisterRequestDto, {
    email: 'player@example.com',
    password,
    displayName: 'Player',
  });
  const errors = await validate(dto);
  return errors.filter((error) => error.property === 'password');
}

describe('UC-104 Register, log in and read the player profile', () => {
  describe('RegisterRequestDto password', () => {
    // Validation contract: register password
    it.each([
      ['72 ASCII characters (72 bytes)', 'a'.repeat(72)],
      ['36 "ñ" (72 bytes)', 'ñ'.repeat(36)],
      ['18 emoji (72 bytes)', '😀'.repeat(18)],
    ])('should_accept_password_when_it_is_%s', async (_case, password) => {
      // Arrange: a password of exactly 72 UTF-8 bytes. Act
      const errors = await passwordErrors(password);

      // Assert
      expect(errors).toEqual([]);
    });

    // A1, validation contract: register password
    it.each([
      ['73 ASCII characters (73 bytes)', 'a'.repeat(73)],
      ['37 "ñ" (74 bytes)', 'ñ'.repeat(37)],
      ['19 emoji (76 bytes)', '😀'.repeat(19)],
    ])('should_reject_password_when_it_is_%s', async (_case, password) => {
      // Arrange: a password over 72 UTF-8 bytes. Act
      const errors = await passwordErrors(password);

      // Assert
      expect(errors).toHaveLength(1);
      expect(errors[0].constraints).toEqual({
        maxUtf8Bytes: 'password must be at most 72 bytes when UTF-8 encoded',
      });
    });

    // A1, validation contract: register password
    it('should_reject_password_when_it_has_fewer_than_8_characters', async () => {
      // Arrange: 7 characters that take 14 bytes. Act
      const errors = await passwordErrors('ñ'.repeat(7));

      // Assert
      expect(errors).toHaveLength(1);
      expect(errors[0].constraints).toHaveProperty('minLength');
    });
  });

  async function loginPasswordErrors(password: string) {
    const dto = plainToInstance(LoginRequestDto, {
      email: 'player@example.com',
      password,
    });
    const errors = await validate(dto);
    return errors.filter((error) => error.property === 'password');
  }

  describe('LoginRequestDto password', () => {
    // Validation contract: log in password
    it.each([
      ['72 ASCII characters (72 bytes)', 'a'.repeat(72)],
      ['36 "ñ" (72 bytes)', 'ñ'.repeat(36)],
      ['18 emoji (72 bytes)', '😀'.repeat(18)],
    ])(
      'should_accept_login_password_when_it_is_%s',
      async (_case, password) => {
        // Act
        const errors = await loginPasswordErrors(password);

        // Assert
        expect(errors).toEqual([]);
      },
    );

    // A1, UC-104 open question 1: no stored password is longer than 72 bytes.
    it.each([
      ['73 ASCII characters (73 bytes)', 'a'.repeat(73)],
      ['37 "ñ" (74 bytes)', 'ñ'.repeat(37)],
      ['19 emoji (76 bytes)', '😀'.repeat(19)],
    ])(
      'should_reject_login_password_when_it_is_%s',
      async (_case, password) => {
        // Act
        const errors = await loginPasswordErrors(password);

        // Assert
        expect(errors).toHaveLength(1);
        expect(errors[0].constraints).toEqual({
          maxUtf8Bytes: 'password must be at most 72 bytes when UTF-8 encoded',
        });
      },
    );
  });

  async function validateDisplayName(displayName: unknown) {
    const dto = plainToInstance(RegisterRequestDto, {
      email: 'player@example.com',
      password: 'correct-horse',
      displayName,
    });
    const errors = await validate(dto);
    return {
      dto,
      errors: errors.filter((error) => error.property === 'displayName'),
    };
  }

  describe('RegisterRequestDto displayName', () => {
    // A1, BR-104-5
    it('should_reject_display_name_when_only_whitespace', async () => {
      // Act
      const { errors } = await validateDisplayName('   ');

      // Assert
      expect(errors).toHaveLength(1);
      expect(errors[0].constraints).toHaveProperty('isNotEmpty');
    });

    // BR-104-5
    it('should_trim_display_name_when_it_has_surrounding_spaces', async () => {
      // Act
      const { dto, errors } = await validateDisplayName('  Ana  ');

      // Assert
      expect(errors).toEqual([]);
      expect(dto.displayName).toBe('Ana');
    });

    // Validation contract: the 50-character limit applies after trimming.
    it('should_accept_display_name_when_it_has_50_characters_plus_spaces', async () => {
      // Act
      const { errors } = await validateDisplayName(` ${'a'.repeat(50)} `);

      // Assert
      expect(errors).toEqual([]);
    });

    // A1
    it('should_reject_display_name_when_it_is_not_a_string', async () => {
      // Act
      const { errors } = await validateDisplayName(42);

      // Assert
      expect(errors).toHaveLength(1);
      expect(errors[0].constraints).toHaveProperty('isString');
    });
  });
});
