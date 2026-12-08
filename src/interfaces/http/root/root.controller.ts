import { Controller, Get, HttpStatus, Redirect } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';

/** Sends visitors of the bare URL to Swagger UI. Not part of the API contract. */
@Controller()
export class RootController {
  @Get()
  @Redirect('/docs', HttpStatus.FOUND)
  @ApiExcludeEndpoint()
  redirectToDocs(): void {}
}
