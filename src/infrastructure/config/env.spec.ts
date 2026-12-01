import { loadEnv } from './env';

const DATABASE_URL = 'postgresql://user:db-password@localhost:5432/hexablock';
const LONG_SECRET = 's'.repeat(32);
const SHORT_SECRET = 'q'.repeat(31);
const REQUIRED = { DATABASE_URL, JWT_SECRET: LONG_SECRET };

/** The message `loadEnv` rejects the source with, or '' when it accepts it. */
function rejectionOf(source: NodeJS.ProcessEnv): string {
  try {
    loadEnv(source);
  } catch (error) {
    return (error as Error).message;
  }
  return '';
}

describe('Startup environment', () => {
  it('should_return_the_configured_values_when_every_variable_is_set', () => {
    // Arrange
    const source = { ...REQUIRED, PORT: '10000', JWT_EXPIRES_IN: '15m' };

    // Act
    const env = loadEnv(source);

    // Assert
    expect(env).toEqual({
      databaseUrl: DATABASE_URL,
      jwtSecret: LONG_SECRET,
      port: 10000,
      jwtExpiresIn: '15m',
    });
  });

  it('should_apply_the_defaults_when_optional_variables_are_unset', () => {
    // Arrange
    const source = { ...REQUIRED };

    // Act
    const env = loadEnv(source);

    // Assert
    expect(env).toMatchObject({ port: 3000, jwtExpiresIn: '1h' });
  });

  it('should_apply_the_defaults_when_optional_variables_are_blank', () => {
    // Arrange
    const source = { ...REQUIRED, PORT: '', JWT_EXPIRES_IN: '  ' };

    // Act
    const env = loadEnv(source);

    // Assert
    expect(env).toMatchObject({ port: 3000, jwtExpiresIn: '1h' });
  });

  it.each(['DATABASE_URL', 'JWT_SECRET'])(
    'should_reject_naming_the_variable_when_%s_is_missing',
    (name) => {
      // Arrange
      const source = { ...REQUIRED, [name]: undefined };

      // Act
      const message = rejectionOf(source);

      // Assert
      expect(message).toContain(`${name} is required`);
    },
  );

  it.each(['DATABASE_URL', 'JWT_SECRET'])(
    'should_reject_naming_the_variable_when_%s_is_blank',
    (name) => {
      // Arrange
      const source = { ...REQUIRED, [name]: '   ' };

      // Act
      const message = rejectionOf(source);

      // Assert
      expect(message).toContain(`${name} is required`);
    },
  );

  it.each(['DATABASE_URL', 'JWT_SECRET'])(
    'should_reject_naming_the_variable_when_%s_is_empty',
    (name) => {
      // Arrange
      const source = { ...REQUIRED, [name]: '' };

      // Act
      const message = rejectionOf(source);

      // Assert
      expect(message).toContain(`${name} is required`);
    },
  );

  it('should_trim_the_jwt_settings_when_they_have_surrounding_spaces', () => {
    // Arrange
    const source = {
      ...REQUIRED,
      JWT_SECRET: ` ${LONG_SECRET} `,
      JWT_EXPIRES_IN: ' 15m ',
    };

    // Act
    const env = loadEnv(source);

    // Assert
    expect(env).toMatchObject({ jwtSecret: LONG_SECRET, jwtExpiresIn: '15m' });
  });

  it('should_reject_the_secret_when_it_has_31_characters_in_production', () => {
    // Arrange
    const source = {
      ...REQUIRED,
      JWT_SECRET: SHORT_SECRET,
      NODE_ENV: 'production',
    };

    // Act
    const message = rejectionOf(source);

    // Assert
    expect(message).toContain('JWT_SECRET must be at least 32 characters');
  });

  it('should_accept_the_secret_when_it_has_32_characters_in_production', () => {
    // Arrange
    const source = { ...REQUIRED, NODE_ENV: 'production' };

    // Act
    const env = loadEnv(source);

    // Assert
    expect(env.jwtSecret).toBe(LONG_SECRET);
  });

  it('should_accept_a_short_secret_when_not_in_production', () => {
    // Arrange
    const source = {
      ...REQUIRED,
      JWT_SECRET: SHORT_SECRET,
      NODE_ENV: 'development',
    };

    // Act
    const env = loadEnv(source);

    // Assert
    expect(env.jwtSecret).toBe(SHORT_SECRET);
  });

  it.each(['abc', '0', '65536', '3000.5'])(
    'should_reject_naming_port_when_it_is_%s',
    (port) => {
      // Arrange
      const source = { ...REQUIRED, PORT: port };

      // Act
      const message = rejectionOf(source);

      // Assert
      expect(message).toContain('PORT must be an integer from 1 to 65535');
    },
  );

  it('should_name_every_problem_when_several_variables_are_invalid', () => {
    // Arrange
    const source = {};

    // Act
    const message = rejectionOf(source);

    // Assert
    expect(message).toContain('DATABASE_URL is required');
    expect(message).toContain('JWT_SECRET is required');
  });

  it('should_not_print_any_value_when_rejecting_the_environment', () => {
    // Arrange: a short secret and a bad port next to a valid database URL
    const source = {
      DATABASE_URL,
      JWT_SECRET: SHORT_SECRET,
      PORT: 'not-a-port',
      NODE_ENV: 'production',
    };

    // Act
    const message = rejectionOf(source);

    // Assert
    expect(message).toContain('JWT_SECRET');
    expect(message).not.toContain(SHORT_SECRET);
    expect(message).not.toContain('not-a-port');
    expect(message).not.toContain('db-password');
  });
});
