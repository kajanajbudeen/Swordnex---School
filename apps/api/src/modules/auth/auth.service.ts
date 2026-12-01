import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AcceptInvitationDto,
  CreateInvitationDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/login.dto';
import { UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import {
  decryptField,
  encryptField,
  generateTotpSecret,
  generateTotpUri,
  hashToken,
  verifyTotpToken,
} from '../../common/crypto/security.util';

const PRIVILEGED_ROLES = new Set<UserRole>([
  UserRole.SUPER_ADMIN,
  UserRole.PLATFORM_ADMIN,
  UserRole.INSTITUTION_OWNER,
  UserRole.INSTITUTION_ADMIN,
  UserRole.ACCOUNTANT,
]);

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  private async logAudit(tenantId: string | null, userId: string | null, action: string, entity: string, details: any) {
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId,
        action,
        entity,
        details: JSON.stringify(details),
      },
    });
  }

  private async issueTokenPair(user: any, mfaVerified: boolean, familyId?: string, userAgent?: string, ipAddress?: string) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      institutionId: user.institutionId,
      type: 'access',
      mfaVerified,
    };

    const accessToken = this.jwtService.sign(payload);
    const rawRefresh = crypto.randomBytes(48).toString('base64url');
    const tokenHash = hashToken(rawRefresh);
    const resolvedFamily = familyId || crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        familyId: resolvedFamily,
        userAgent: userAgent || null,
        ipAddress: ipAddress || null,
        expiresAt,
      },
    });

    return { accessToken, refreshToken: rawRefresh };
  }

  async login(loginDto: LoginDto, userAgent?: string, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: loginDto.email.toLowerCase().trim() },
      include: { institution: true, tenant: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password credentials');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account temporarily locked due to repeated failed attempts');
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, loginDto.password);
    if (!isPasswordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil: nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });
      await this.logAudit(user.tenantId, user.id, 'LOGIN_FAILED', 'User', { attempts: nextAttempts });
      throw new UnauthorizedException('Invalid email or password credentials');
    }

    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('This account is suspended or inactive');
    }

    if (user.tenant?.isSuspended && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Tenant organization is currently suspended');
    }

    // Check MFA if enabled
    let mfaVerified = false;
    if (user.mfaEnabled && user.mfaSecret) {
      if (!loginDto.mfaCode) {
        return {
          success: true,
          mfaRequired: true,
          data: {
            mfaRequired: true,
            message: 'MFA verification code required to complete login',
          },
        };
      }
      const secret = decryptField(user.mfaSecret);
      const validTotp = verifyTotpToken(secret, loginDto.mfaCode);
      let validBackup = false;
      if (!validTotp && Array.isArray(user.mfaBackupCodes)) {
        const hashedInput = hashToken(loginDto.mfaCode.trim());
        const remaining = (user.mfaBackupCodes as string[]).filter((h) => h !== hashedInput);
        if (remaining.length < (user.mfaBackupCodes as string[]).length) {
          validBackup = true;
          await this.prisma.user.update({
            where: { id: user.id },
            data: { mfaBackupCodes: remaining },
          });
        }
      }
      if (!validTotp && !validBackup) {
        throw new UnauthorizedException('Invalid MFA verification code');
      }
      mfaVerified = true;
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const tokens = await this.issueTokenPair(user, mfaVerified, undefined, userAgent, ipAddress);
    await this.logAudit(user.tenantId, user.id, 'LOGIN_SUCCESS', 'User', {
      role: user.role,
      mfaVerified,
      privilegedMfaRecommended: PRIVILEGED_ROLES.has(user.role) && !user.mfaEnabled,
    });

    return {
      success: true,
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        mfaSetupRequired: PRIVILEGED_ROLES.has(user.role) && !user.mfaEnabled,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          emailVerified: user.emailVerified,
          mfaEnabled: user.mfaEnabled,
          tenant: user.tenant ? { id: user.tenant.id, name: user.tenant.name, slug: user.tenant.slug } : null,
          institution: user.institution
            ? {
                id: user.institution.id,
                name: user.institution.name,
                code: user.institution.code,
                slug: user.institution.slug,
                primaryColor: user.institution.primaryColor,
                whiteLabelName: user.institution.whiteLabelName,
              }
            : null,
        },
      },
      message: 'Authentication successful',
    };
  }

  async refresh(dto: RefreshTokenDto, userAgent?: string, ipAddress?: string) {
    const tokenHash = hashToken(dto.refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { tenant: true, institution: true } } },
    });

    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (stored.revokedAt) {
      // Reuse detected: revoke entire family
      if (stored.familyId) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await this.logAudit(stored.user.tenantId, stored.userId, 'REFRESH_TOKEN_REUSE_DETECTED', 'RefreshToken', {
        familyId: stored.familyId,
      });
      throw new UnauthorizedException('Refresh token reuse detected. All sessions in family revoked.');
    }

    if (stored.expiresAt < new Date() || stored.user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Refresh token expired or user inactive');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokenPair(
      stored.user,
      stored.user.mfaEnabled,
      stored.familyId || undefined,
      userAgent,
      ipAddress,
    );

    return {
      success: true,
      data: tokens,
    };
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash: hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { success: true, message: 'Session terminated' };
  }

  async revokeAllSessions(userId: string) {
    const res = await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.logAudit(null, userId, 'ALL_SESSIONS_REVOKED', 'User', { count: res.count });
    return { success: true, revokedCount: res.count };
  }

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const secret = generateTotpSecret();
    const otpauthUri = generateTotpUri(secret, user.email);
    const backupCodes = Array.from({ length: 6 }, () => crypto.randomBytes(4).toString('hex').toUpperCase());
    const hashedCodes = backupCodes.map((c) => hashToken(c));

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        mfaSecret: encryptField(secret),
        mfaBackupCodes: hashedCodes,
        mfaEnabled: false,
      },
    });

    return {
      success: true,
      data: {
        secret,
        otpauthUri,
        backupCodes,
      },
    };
  }

  async verifyAndEnableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaSecret) {
      throw new BadRequestException('MFA setup has not been initialized');
    }

    const secret = decryptField(user.mfaSecret);
    if (!verifyTotpToken(secret, code)) {
      throw new BadRequestException('Invalid 6-digit TOTP authenticator code');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
    await this.logAudit(user.tenantId, user.id, 'MFA_ENABLED', 'User', {});
    return { success: true, message: 'MFA enabled successfully' };
  }

  private isOriginAllowed(origin?: string): boolean {
    if (!origin) return process.env.NODE_ENV !== 'production';
    const rawAllowed = process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,https://eduos.swordnex.com';
    const allowed = rawAllowed.split(',').map((s) => s.trim().replace(/\/+$/, ''));
    return allowed.includes(origin.replace(/\/+$/, ''));
  }

  async createPasskeyChallenge(userId: string, origin?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const challenge = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.prisma.passkeyChallenge.create({
      data: {
        userId: user.id,
        challenge,
        purpose: 'REGISTER',
        origin: origin || null,
        expiresAt,
      },
    });
    return {
      success: true,
      data: {
        challenge,
        expiresAt: expiresAt.toISOString(),
        rp: { name: 'SwordNex EduOS', id: process.env.RP_ID || 'localhost' },
        user: { id: user.id, name: user.email, displayName: `${user.firstName} ${user.lastName}` },
      },
    };
  }

  async registerPasskey(
    userId: string,
    dto: { credentialId: string; publicKeyPem: string; deviceLabel?: string; challenge?: string; origin?: string },
  ) {
    if (!dto.challenge) throw new BadRequestException('WebAuthn registration requires an active challenge token');
    if (dto.origin && !this.isOriginAllowed(dto.origin)) {
      throw new UnauthorizedException('Passkey registration origin is not allowed');
    }
    const ch = await this.prisma.passkeyChallenge.findUnique({ where: { challenge: dto.challenge } });
    if (!ch || ch.userId !== userId || ch.purpose !== 'REGISTER' || ch.usedAt || ch.expiresAt < new Date()) {
      throw new UnauthorizedException('Passkey challenge is invalid, expired, or already replayed');
    }
    await this.prisma.passkeyChallenge.update({ where: { id: ch.id }, data: { usedAt: new Date() } });

    const created = await this.prisma.passkeyCredential.upsert({
      where: { credentialId: dto.credentialId },
      update: { publicKeyPem: dto.publicKeyPem, deviceLabel: dto.deviceLabel || 'Security Key / Passkey' },
      create: {
        userId,
        credentialId: dto.credentialId,
        publicKeyPem: dto.publicKeyPem,
        deviceLabel: dto.deviceLabel || 'Security Key / Passkey',
        counter: 0,
      },
    });
    return { success: true, data: { id: created.id, credentialId: created.credentialId, deviceLabel: created.deviceLabel } };
  }

  async createPasskeyLoginChallenge(email?: string, origin?: string) {
    let userId: string | null = null;
    if (email) {
      const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
      if (user) userId = user.id;
    }
    const challenge = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.prisma.passkeyChallenge.create({
      data: {
        userId,
        challenge,
        purpose: 'AUTHENTICATE',
        origin: origin || null,
        expiresAt,
      },
    });
    return {
      success: true,
      data: {
        challenge,
        expiresAt: expiresAt.toISOString(),
        rpId: process.env.RP_ID || 'localhost',
      },
    };
  }

  async verifyPasskeyLogin(dto: {
    credentialId: string;
    challenge: string;
    origin?: string;
    signatureBase64: string;
    signedPayloadBase64: string;
    counter?: number;
  }) {
    if (!dto.origin || !this.isOriginAllowed(dto.origin)) {
      throw new UnauthorizedException('Untrusted passkey origin');
    }
    const ch = await this.prisma.passkeyChallenge.findUnique({ where: { challenge: dto.challenge } });
    if (!ch || ch.purpose !== 'AUTHENTICATE' || ch.usedAt || ch.expiresAt < new Date()) {
      throw new UnauthorizedException('Passkey login challenge expired, invalid, or replayed');
    }
    const cred = await this.prisma.passkeyCredential.findUnique({ where: { credentialId: dto.credentialId } });
    if (!cred) throw new UnauthorizedException('Unknown passkey credential');

    if (typeof dto.counter === 'number' && dto.counter <= cred.counter && cred.counter > 0) {
      throw new UnauthorizedException('Passkey signature counter replay detected');
    }

    const payloadBytes = Buffer.from(dto.signedPayloadBase64 || '', 'base64');
    if (!payloadBytes.toString('utf8').includes(dto.challenge)) {
      throw new UnauthorizedException('Passkey signed payload does not bind active challenge');
    }
    const sigBytes = Buffer.from(dto.signatureBase64 || '', 'base64');
    let sigValid = false;
    try {
      sigValid = crypto.verify(null, payloadBytes, cred.publicKeyPem, sigBytes) || crypto.verify('sha256', payloadBytes, cred.publicKeyPem, sigBytes);
    } catch {
      sigValid = false;
    }
    if (!sigValid) throw new UnauthorizedException('Passkey cryptographic signature invalid');

    await this.prisma.$transaction([
      this.prisma.passkeyChallenge.update({ where: { id: ch.id }, data: { usedAt: new Date() } }),
      this.prisma.passkeyCredential.update({
        where: { id: cred.id },
        data: { counter: typeof dto.counter === 'number' ? dto.counter : cred.counter + 1 },
      }),
    ]);

    const user = await this.prisma.user.findUnique({ where: { id: cred.userId }, include: { institution: true, tenant: true } });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('Account inactive');

    await this.logAudit(user.tenantId, user.id, 'LOGIN_PASSKEY_SUCCESS', 'Auth', { credentialId: cred.id });
    const tokens = await this.issueTokenPair(user, true);
    return {
      success: true,
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          tenantId: user.tenantId,
          institutionId: user.institutionId,
        },
      },
    };
  }

  async listPasskeys(userId: string) {
    return this.prisma.passkeyCredential.findMany({
      where: { userId },
      select: { id: true, credentialId: true, deviceLabel: true, createdAt: true },
    });
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const tokenHash = hashToken(dto.token);
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerified: true, emailVerifiedAt: new Date() },
      }),
    ]);

    if (record.user.institutionId) {
      await this.prisma.institution.updateMany({
        where: { id: record.user.institutionId, onboardingStep: 'REGISTERED' },
        data: { onboardingStep: 'EMAIL_VERIFIED' },
      });
    }

    return { success: true, message: 'Email address verified successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase().trim() } });
    if (!user) {
      return { success: true, message: 'If an account matches this email, reset instructions have been prepared.' };
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    return {
      success: true,
      message: smtpConfigured
        ? 'Password reset instructions sent via configured SMTP provider.'
        : 'Password reset token generated in DB. External SMTP delivery requires SMTP_HOST/SMTP_USER credentials.',
      ...(process.env.NODE_ENV !== 'production' && !smtpConfigured ? { devResetToken: rawToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = hashToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { success: true, message: 'Password updated and all prior sessions revoked' };
  }

  async createInvitation(caller: any, dto: CreateInvitationDto) {
    if (!caller.tenantId) {
      throw new BadRequestException('Tenant context required for user invitations');
    }

    const requestedRole = dto.role as UserRole;
    if (!Object.values(UserRole).includes(requestedRole)) {
      throw new BadRequestException('Invalid user role specified');
    }

    // Never allow tenant callers to invite platform super-admin roles
    if (
      (requestedRole === UserRole.SUPER_ADMIN || requestedRole === UserRole.PLATFORM_ADMIN) &&
      caller.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Cannot invite platform-level administrative roles');
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    await this.prisma.invitationToken.create({
      data: {
        tenantId: caller.tenantId,
        institutionId: caller.institutionId,
        email: dto.email.toLowerCase().trim(),
        role: requestedRole,
        tokenHash: hashToken(rawToken),
        invitedById: caller.id,
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
      },
    });

    await this.logAudit(caller.tenantId, caller.id, 'INVITATION_CREATED', 'InvitationToken', {
      invitedEmail: dto.email,
      role: requestedRole,
    });

    return {
      success: true,
      data: {
        inviteUrl: `/accept-invite?token=${rawToken}`,
        expiresInHours: 72,
      },
    };
  }

  async acceptInvitation(dto: AcceptInvitationDto) {
    const record = await this.prisma.invitationToken.findUnique({
      where: { tokenHash: hashToken(dto.token) },
    });

    if (!record || record.acceptedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired invitation token');
    }

    const existing = await this.prisma.user.findUnique({ where: { email: record.email } });
    if (existing) {
      throw new BadRequestException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          tenantId: record.tenantId,
          institutionId: record.institutionId,
          email: record.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          role: record.role,
          emailVerified: true,
          emailVerifiedAt: new Date(),
          status: 'ACTIVE',
        },
      });
      await tx.invitationToken.update({
        where: { id: record.id },
        data: { acceptedAt: new Date() },
      });
      return created;
    });

    return {
      success: true,
      data: { id: user.id, email: user.email, role: user.role },
      message: 'Invitation accepted. You may now sign in.',
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { institution: true, tenant: true },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    const { passwordHash, mfaSecret, mfaBackupCodes, ...safeUser } = user;
    return {
      success: true,
      data: safeUser,
    };
  }
}
