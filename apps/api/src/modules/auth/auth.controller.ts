import { Controller, Post, Body, Get, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import {
  AcceptInvitationDto,
  CreateInvitationDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
  VerifyEmailDto,
  VerifyMfaDto,
} from './dto/login.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: 'Login user and issue rotating JWT pair (with MFA challenge if enabled)' })
  @ApiResponse({ status: 200, description: 'Authenticated' })
  async login(@Body() loginDto: LoginDto, @Req() req: any) {
    return this.authService.login(loginDto, req.headers['user-agent'], req.ip);
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and issue fresh access token' })
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: any) {
    return this.authService.refresh(dto, req.headers['user-agent'], req.ip);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout and revoke refresh token' })
  async logout(@CurrentUser() user: any, @Body() body: { refreshToken?: string }) {
    return this.authService.logout(user.id, body?.refreshToken);
  }

  @Post('revoke-sessions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all active sessions for current user' })
  async revokeSessions(@CurrentUser() user: any) {
    return this.authService.revokeAllSessions(user.id);
  }

  @Post('verify-email')
  @ApiOperation({ summary: 'Verify account email address with verification token' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Request password reset token' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password and revoke all existing sessions' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('invitations')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.HR_MANAGER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create secure user onboarding invitation link' })
  async createInvitation(@CurrentUser() user: any, @Body() dto: CreateInvitationDto) {
    return this.authService.createInvitation(user, dto);
  }

  @Post('accept-invitation')
  @ApiOperation({ summary: 'Accept user onboarding invitation link and set password' })
  async acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.authService.acceptInvitation(dto);
  }

  @Post('mfa/setup')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate TOTP MFA secret and backup codes' })
  async setupMfa(@CurrentUser() user: any) {
    return this.authService.setupMfa(user.id);
  }

  @Post('mfa/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify TOTP code and enable MFA' })
  async verifyMfa(@CurrentUser() user: any, @Body() dto: VerifyMfaDto) {
    return this.authService.verifyAndEnableMfa(user.id, dto.code);
  }

  @Post('passkeys/challenge')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Issue expiring WebAuthn / Passkey registration challenge' })
  passkeyChallenge(@CurrentUser() user: any, @Body() body: { origin?: string }) {
    return this.authService.createPasskeyChallenge(user.id, body?.origin);
  }

  @Post('passkeys/register')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify single-use challenge & origin and register passkey credential' })
  registerPasskey(@CurrentUser() user: any, @Body() body: any) {
    return this.authService.registerPasskey(user.id, body);
  }

  @Post('passkeys/login/challenge')
  @ApiOperation({ summary: 'Issue expiring WebAuthn passkey authentication challenge' })
  passkeyLoginChallenge(@Body() body: { email?: string; origin?: string }) {
    return this.authService.createPasskeyLoginChallenge(body?.email, body?.origin);
  }

  @Post('passkeys/login')
  @ApiOperation({ summary: 'Authenticate with signed passkey assertion and replay-checked counter' })
  passkeyLogin(@Body() body: any) {
    return this.authService.verifyPasskeyLogin(body);
  }

  @Get('passkeys')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  listPasskeys(@CurrentUser() user: any) {
    return this.authService.listPasskeys(user.id);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  async getProfile(@CurrentUser() user: any) {
    return this.authService.getProfile(user.id);
  }
}
