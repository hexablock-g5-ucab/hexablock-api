import { DomainError } from '../../domain/errors/domain.error';
import { SUPPORTED_LEVEL_SCHEMA_VERSION } from '../../domain/levels/level-definition';

/** The level's `schemaVersion` is not a wire format the API accepts (UC-103 BR-103-3). */
export class UnsupportedSchemaVersionError extends DomainError {
  override name = 'UnsupportedSchemaVersionError';
  readonly kind = 'invalid_input';

  constructor() {
    super(`schemaVersion must be ${SUPPORTED_LEVEL_SCHEMA_VERSION}.`);
  }
}
