import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { HealthResponseDto } from './health.dto';

/**
 * Liveness probe for the hosting provider. It is public and deliberately does
 * not touch the database, so a database outage does not restart the service.
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Liveness check (no database access)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The process is serving requests',
    type: HealthResponseDto,
  })
  check(): HealthResponseDto {
    return { status: 'ok' };
  }
}
