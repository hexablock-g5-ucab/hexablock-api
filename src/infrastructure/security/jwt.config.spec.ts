import { readJwtConfig } from './jwt.config';

describe('readJwtConfig', () => {
  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '   '],
  ])(
    'should_fail_naming_only_the_variable_when_jwt_secret_is_%s',
    (_case, secret) => {
      // Act
      const read = () => readJwtConfig({ JWT_SECRET: secret });

      // Assert
      expect(read).toThrow(
        new Error('Invalid environment: JWT_SECRET is required.'),
      );
    },
  );

  it('should_default_to_one_hour_when_jwt_expires_in_is_unset', () => {
    // Act
    const config = readJwtConfig({ JWT_SECRET: 'secret', JWT_EXPIRES_IN: ' ' });

    // Assert
    expect(config).toEqual({ secret: 'secret', expiresIn: '1h' });
  });

  it('should_read_secret_and_lifetime_when_both_are_set', () => {
    // Act
    const config = readJwtConfig({
      JWT_SECRET: ' secret ',
      JWT_EXPIRES_IN: '15m',
    });

    // Assert
    expect(config).toEqual({ secret: 'secret', expiresIn: '15m' });
  });
});
