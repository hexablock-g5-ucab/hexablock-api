import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  LOGIN_USE_CASE,
  READ_PROFILE_USE_CASE,
  REGISTER_USER_USE_CASE,
} from '../../../application/use-cases/auth/auth-use-case.tokens';
import type {
  LoginInput,
  LoginOutput,
} from '../../../application/use-cases/auth/login.use-case';
import type { ReadProfileInput } from '../../../application/use-cases/auth/read-profile.use-case';
import type { RegisterUserInput } from '../../../application/use-cases/auth/register-user.use-case';
import type { UserProfile } from '../../../application/use-cases/auth/user-profile';
import type { UseCase } from '../../../application/use-cases/use-case';
import { ApiProblemResponses } from '../filters/api-problem-responses.decorator';
import {
  AccessTokenResponseDto,
  LoginRequestDto,
  RegisterRequestDto,
  UserProfileResponseDto,
} from './auth.dto';
import type { AuthenticatedUser } from './authenticated-user';
import { CurrentUser } from './current-user.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(
    @Inject(REGISTER_USER_USE_CASE)
    private readonly registerUser: UseCase<RegisterUserInput, UserProfile>,
    @Inject(LOGIN_USE_CASE)
    private readonly logIn: UseCase<LoginInput, LoginOutput>,
    @Inject(READ_PROFILE_USE_CASE)
    private readonly readProfile: UseCase<ReadProfileInput, UserProfile>,
  ) {}

  @Post('auth/register')
  @ApiOperation({ summary: 'Register a player account' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Account created',
    type: UserProfileResponseDto,
  })
  @ApiProblemResponses(400, 409)
  register(@Body() body: RegisterRequestDto): Promise<UserProfileResponseDto> {
    return this.registerUser.execute({
      email: body.email,
      password: body.password,
      displayName: body.displayName,
    });
  }

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and obtain a JWT' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Credentials accepted',
    type: AccessTokenResponseDto,
  })
  @ApiProblemResponses(400, 401)
  login(@Body() body: LoginRequestDto): Promise<AccessTokenResponseDto> {
    return this.logIn.execute({ email: body.email, password: body.password });
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Read the authenticated player profile' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Profile of the token owner',
    type: UserProfileResponseDto,
  })
  @ApiProblemResponses(401)
  me(@CurrentUser() user: AuthenticatedUser): Promise<UserProfileResponseDto> {
    // The identity comes from the verified token only (BR-104-8).
    return this.readProfile.execute({ userId: user.userId });
  }
}
