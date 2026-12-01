import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateInstitutionDto, RegisterOnboardingDto } from './dto/create-institution.dto';
import { UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { hashToken } from '../../common/crypto/security.util';
import { CBSE_9_POINT_GRADING, UGC_10_POINT_GRADING } from '@swordnex/configuration';

@Injectable()
export class InstitutionsService {
  constructor(private prisma: PrismaService) {}

  async findAll(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.runWithTenantRls(user.tenantId, isSuperAdmin, async (tx) => {
      return tx.institution.findMany({
        where: isSuperAdmin ? {} : { tenantId: user.tenantId },
        include: {
          campuses: true,
          academicYears: true,
          _count: {
            select: { students: true, staff: true, classes: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    });
  }

  async findOne(id: string, user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const institution = await this.prisma.runWithTenantRls(user.tenantId, isSuperAdmin, async (tx) => {
      return tx.institution.findUnique({
        where: { id },
        include: {
          campuses: true,
          classes: { include: { sections: true } },
          academicYears: true,
          gradingScales: true,
          _count: { select: { students: true, staff: true, admissions: true } },
        },
      });
    });

    if (!institution) {
      throw new NotFoundException(`Institution #${id} not found`);
    }
    if (!isSuperAdmin && institution.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    return institution;
  }

  async create(dto: CreateInstitutionDto, user: any) {
    const existing = await this.prisma.institution.findUnique({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`Institution code '${dto.code}' already exists`);
    }

    const tenantId = user.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Caller has no tenant context');
    }

    const slug = dto.code.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const institution = await this.prisma.institution.create({
      data: {
        tenantId,
        name: dto.name,
        code: dto.code,
        slug,
        type: dto.type,
        email: dto.email,
        phone: dto.phone,
        address: dto.address,
        city: dto.city,
        state: dto.state,
        verificationStatus: user.role === UserRole.SUPER_ADMIN ? 'VERIFIED' : 'PENDING',
      },
    });

    return {
      success: true,
      data: institution,
      message: 'Institution created successfully',
    };
  }

  async registerOnboarding(dto: RegisterOnboardingDto) {
    const cleanSlug = dto.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.adminEmail.toLowerCase().trim() },
    });
    if (existingUser) {
      throw new ConflictException('An account with this email is already registered');
    }

    const existingInst = await this.prisma.institution.findFirst({
      where: { OR: [{ code: dto.institutionCode }, { slug: cleanSlug }] },
    });
    if (existingInst) {
      throw new ConflictException('Institution code or portal slug already exists');
    }

    const passwordHash = await argon2.hash(dto.adminPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const rawVerifyToken = crypto.randomBytes(32).toString('base64url');

    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { code: dto.planCode || 'STARTER' },
    });

    const result = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          slug: `${cleanSlug}-${Date.now().toString().slice(-4)}`,
          name: dto.institutionName,
          status: 'TRIAL',
          plan: plan?.code || 'STARTER',
          maxStudents: plan?.maxStudents || 500,
          maxStaff: plan?.maxStaff || 50,
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      const institution = await tx.institution.create({
        data: {
          tenantId: tenant.id,
          name: dto.institutionName,
          code: dto.institutionCode.toUpperCase(),
          slug: cleanSlug,
          category: dto.category || 'SCHOOL',
          type: dto.type,
          boardType: dto.boardType || 'CBSE',
          email: dto.adminEmail.toLowerCase().trim(),
          phone: dto.phone,
          address: dto.address,
          city: dto.city,
          state: dto.state,
          verificationStatus: 'PENDING',
          onboardingStep: 'REGISTERED',
          enabledModules: [
            'SIS',
            'ADMISSIONS',
            'ATTENDANCE',
            'EXAMS',
            'FEES',
            'COMMUNICATION',
            'LMS',
            'COMPLIANCE',
            'PUBLIC_PORTAL',
          ],
        },
      });

      await tx.campus.create({
        data: {
          institutionId: institution.id,
          name: 'Main Campus',
          code: 'MAIN',
          city: dto.city,
          state: dto.state,
          isMainCampus: true,
        },
      });

      await tx.academicYear.create({
        data: {
          institutionId: institution.id,
          name: '2026-2027',
          startDate: new Date('2026-06-01'),
          endDate: new Date('2027-05-31'),
          isCurrent: true,
        },
      });

      const isCollege = (dto.category || 'SCHOOL') === 'COLLEGE';
      await tx.gradingScale.create({
        data: {
          tenantId: tenant.id,
          institutionId: institution.id,
          name: isCollege ? 'UGC 10-Point Grading' : 'CBSE 9-Point Grading',
          boardOrBody: dto.boardType || (isCollege ? 'UGC_CBCS' : 'CBSE'),
          isDefault: true,
          rules: (isCollege ? UGC_10_POINT_GRADING : CBSE_9_POINT_GRADING) as any,
        },
      });

      await tx.chartOfAccount.createMany({
        data: [
          { tenantId: tenant.id, institutionId: institution.id, accountCode: '1001', accountName: 'Cash & Bank Account', accountType: 'ASSET' },
          { tenantId: tenant.id, institutionId: institution.id, accountCode: '2001', accountName: 'Refunds Payable', accountType: 'LIABILITY' },
          { tenantId: tenant.id, institutionId: institution.id, accountCode: '4001', accountName: 'Tuition Fee Revenue', accountType: 'REVENUE' },
          { tenantId: tenant.id, institutionId: institution.id, accountCode: '5001', accountName: 'Payment Gateway Charges', accountType: 'EXPENSE' },
        ],
      });

      if (plan) {
        await tx.tenantSubscription.create({
          data: {
            tenantId: tenant.id,
            planId: plan.id,
            billingCycle: dto.billingCycle || 'MONTHLY',
            amountBilled: 0,
            status: 'TRIAL',
            endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            nextBillingDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          },
        });
      }

      const adminUser = await tx.user.create({
        data: {
          tenantId: tenant.id,
          institutionId: institution.id,
          email: dto.adminEmail.toLowerCase().trim(),
          passwordHash,
          firstName: dto.adminFirstName,
          lastName: dto.adminLastName,
          phone: dto.phone,
          role: UserRole.INSTITUTION_ADMIN,
          emailVerified: false,
          status: 'ACTIVE',
        },
      });

      await tx.emailVerificationToken.create({
        data: {
          userId: adminUser.id,
          tokenHash: hashToken(rawVerifyToken),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId: tenant.id,
          userId: adminUser.id,
          action: 'INSTITUTION_REGISTERED',
          entity: 'Institution',
          entityId: institution.id,
          details: JSON.stringify({ code: institution.code, slug: cleanSlug }),
        },
      });

      return { tenant, institution, adminUser };
    });

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    return {
      success: true,
      data: {
        tenantId: result.tenant.id,
        institutionId: result.institution.id,
        institutionCode: result.institution.code,
        portalSlug: result.institution.slug,
        onboardingStep: 'REGISTERED',
        emailVerificationRequired: true,
        ...(process.env.NODE_ENV !== 'production' && !smtpConfigured ? { devVerificationToken: rawVerifyToken } : {}),
      },
      message: 'Institution registered. Complete email verification to proceed with onboarding.',
    };
  }

  async updateSetup(id: string, user: any, body: any) {
    const inst = await this.findOne(id, user);
    const updated = await this.prisma.institution.update({
      where: { id: inst.id },
      data: {
        ...(body.primaryColor ? { primaryColor: body.primaryColor } : {}),
        ...(body.whiteLabelName !== undefined ? { whiteLabelName: body.whiteLabelName } : {}),
        ...(body.logoUrl !== undefined ? { logoUrl: body.logoUrl } : {}),
        ...(body.enabledModules ? { enabledModules: body.enabledModules } : {}),
        ...(body.boardType ? { boardType: body.boardType } : {}),
        ...(body.onboardingStep ? { onboardingStep: body.onboardingStep } : {}),
        ...(body.settings ? { settings: body.settings } : {}),
      },
    });
    return { success: true, data: updated };
  }

  async getDashboardKpis(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.runWithTenantRls(user.tenantId, isSuperAdmin, async (tx) => {
      const tenantFilter = isSuperAdmin ? {} : { tenantId: user.tenantId };
      const instFilter = isSuperAdmin ? {} : { institution: { tenantId: user.tenantId } };

      const [institutionsCount, studentsCount, staffCount, classesCount, attendanceTotal, attendancePresent, feeSum] =
        await Promise.all([
          tx.institution.count({ where: tenantFilter }),
          tx.student.count({ where: tenantFilter }),
          tx.staff.count({ where: tenantFilter }),
          tx.class.count({ where: instFilter }),
          tx.attendanceRecord.count({ where: tenantFilter }),
          tx.attendanceRecord.count({ where: { ...tenantFilter, status: 'PRESENT' } }),
          tx.feeTransaction.aggregate({
            where: { ...tenantFilter, status: 'COMPLETED' },
            _sum: { amount: true },
          }),
        ]);

      const attendanceRate =
        attendanceTotal > 0 ? `${((attendancePresent / attendanceTotal) * 100).toFixed(1)}%` : 'No logs yet';

      return {
        institutions: institutionsCount,
        students: studentsCount,
        staff: staffCount,
        classes: classesCount,
        attendanceRate,
        totalFeeCollected: Number(feeSum._sum.amount || 0),
      };
    });
  }
}
