import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

@Injectable()
export class SuperAdminService {
  constructor(private prisma: PrismaService) {}

  async getPlatformOverview() {
    const [tenants, institutions, users, activeSubs, allSubs, invoices, coupons, aiAgg, featureFlags, customDomains, backups, tickets, incidents] =
      await Promise.all([
        this.prisma.tenant.findMany({ include: { subscriptions: { include: { plan: true } } }, orderBy: { createdAt: 'desc' } }),
        this.prisma.institution.findMany({ include: { _count: { select: { students: true, staff: true } } }, orderBy: { createdAt: 'desc' } }),
        this.prisma.user.count(),
        this.prisma.tenantSubscription.findMany({ where: { status: { in: ['ACTIVE', 'TRIAL', 'GRACE'] } }, include: { plan: true } }),
        this.prisma.tenantSubscription.findMany({ include: { plan: true } }),
        this.prisma.saasInvoice.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
        this.prisma.discountCoupon.findMany({ orderBy: { createdAt: 'desc' } }),
        this.prisma.aiUsageLog.aggregate({ _sum: { totalTokens: true, estimatedCostUsd: true }, _count: { _all: true } }),
        this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } }),
        this.prisma.customDomain.findMany({ orderBy: { createdAt: 'desc' } }),
        this.prisma.backupRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
        this.prisma.helpdeskTicket.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
        this.prisma.incidentReport.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
      ]);

    const plans = await this.prisma.subscriptionPlan.findMany({ orderBy: { monthlyPrice: 'asc' } });

    let mrr = 0;
    for (const sub of activeSubs) {
      if (sub.status === 'ACTIVE' || sub.status === 'GRACE') {
        mrr += sub.billingCycle === 'ANNUAL' ? Number(sub.plan.annualPrice) / 12 : Number(sub.plan.monthlyPrice);
      }
    }
    const arr = mrr * 12;
    const cancelledCount = allSubs.filter((s) => s.status === 'CANCELLED').length;
    const churnRatePct = allSubs.length > 0 ? Number(((cancelledCount / allSubs.length) * 100).toFixed(2)) : 0;

    const totalStorageMb = tenants.reduce((s, t) => s + t.storageUsedMb, 0);
    const totalApiCalls = tenants.reduce((s, t) => s + t.apiCallCount, 0);

    return {
      metrics: {
        totalTenants: tenants.length,
        totalInstitutions: institutions.length,
        totalUsers: users,
        mrr: Number(mrr.toFixed(2)),
        arr: Number(arr.toFixed(2)),
        churnRatePct,
        totalAiTokens: aiAgg._sum.totalTokens || 0,
        totalAiCostUsd: Number(aiAgg._sum.estimatedCostUsd || 0),
        totalStorageMb: Number(totalStorageMb.toFixed(2)),
        totalApiCalls,
      },
      tenants,
      institutions,
      plans,
      invoices,
      coupons,
      featureFlags,
      customDomains,
      backups,
      tickets,
      incidents,
    };
  }

  async upsertPlan(dto: any) {
    return this.prisma.subscriptionPlan.upsert({
      where: { code: dto.code.toUpperCase() },
      update: {
        name: dto.name,
        monthlyPrice: Number(dto.monthlyPrice),
        annualPrice: Number(dto.annualPrice),
        perStudentPrice: Number(dto.perStudentPrice || 0),
        perBranchPrice: Number(dto.perBranchPrice || 0),
        aiAddonPricePer1k: Number(dto.aiAddonPricePer1k || 0),
        storageAddonPricePerGb: Number(dto.storageAddonPricePerGb || 0),
        maxStudents: Number(dto.maxStudents || 500),
        maxStaff: Number(dto.maxStaff || 50),
        maxCampuses: Number(dto.maxCampuses || 1),
        aiCredits: Number(dto.aiCredits || 1000),
        modulePricingJson: dto.modulePricingJson || {},
        featuresJson: dto.featuresJson || [],
      },
      create: {
        code: dto.code.toUpperCase(),
        name: dto.name,
        monthlyPrice: Number(dto.monthlyPrice),
        annualPrice: Number(dto.annualPrice),
        perStudentPrice: Number(dto.perStudentPrice || 0),
        perBranchPrice: Number(dto.perBranchPrice || 0),
        aiAddonPricePer1k: Number(dto.aiAddonPricePer1k || 0),
        storageAddonPricePerGb: Number(dto.storageAddonPricePerGb || 0),
        maxStudents: Number(dto.maxStudents || 500),
        maxStaff: Number(dto.maxStaff || 50),
        maxCampuses: Number(dto.maxCampuses || 1),
        aiCredits: Number(dto.aiCredits || 1000),
        modulePricingJson: dto.modulePricingJson || {},
        featuresJson: dto.featuresJson || [],
      },
    });
  }

  async createCoupon(dto: any) {
    return this.prisma.discountCoupon.upsert({
      where: { code: dto.code.toUpperCase() },
      update: {
        discountPercent: Number(dto.discountPercent || 0),
        discountFlat: Number(dto.discountFlat || 0),
        maxUses: Number(dto.maxUses || 100),
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        isActive: dto.isActive !== false,
      },
      create: {
        code: dto.code.toUpperCase(),
        discountPercent: Number(dto.discountPercent || 0),
        discountFlat: Number(dto.discountFlat || 0),
        maxUses: Number(dto.maxUses || 100),
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        isActive: dto.isActive !== false,
      },
    });
  }

  async createSubscriptionInvoice(dto: {
    tenantId: string;
    planCode: string;
    billingCycle: 'MONTHLY' | 'ANNUAL';
    studentCount?: number;
    branchCount?: number;
    addonAiCredits?: number;
    addonStorageGb?: number;
    couponCode?: string;
    gracePeriodDays?: number;
  }) {
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: dto.planCode.toUpperCase() } });
    if (!plan) throw new NotFoundException('Subscription plan not found');

    const basePrice = dto.billingCycle === 'ANNUAL' ? Number(plan.annualPrice) : Number(plan.monthlyPrice);
    const studentCharges = Number(dto.studentCount || 0) * Number(plan.perStudentPrice);
    const branchCharges = Math.max(0, Number(dto.branchCount || 1) - 1) * Number(plan.perBranchPrice);
    const aiAddonCharges = (Number(dto.addonAiCredits || 0) / 1000) * Number(plan.aiAddonPricePer1k);
    const storageAddonCharges = Number(dto.addonStorageGb || 0) * Number(plan.storageAddonPricePerGb);

    const subtotal = basePrice + studentCharges + branchCharges + aiAddonCharges + storageAddonCharges;
    let discountAmount = 0;

    if (dto.couponCode) {
      const coupon = await this.prisma.discountCoupon.findUnique({ where: { code: dto.couponCode.toUpperCase() } });
      if (coupon && coupon.isActive && coupon.usedCount < coupon.maxUses && (!coupon.validUntil || coupon.validUntil > new Date())) {
        discountAmount = (subtotal * coupon.discountPercent) / 100 + Number(coupon.discountFlat);
        await this.prisma.discountCoupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
      }
    }

    const netBeforeTax = Math.max(0, subtotal - discountAmount);
    const taxAmount = Number((netBeforeTax * 0.18).toFixed(2));
    const totalAmount = Number((netBeforeTax + taxAmount).toFixed(2));
    const endDate = new Date(Date.now() + (dto.billingCycle === 'ANNUAL' ? 365 : 30) * 86400000);
    const graceEndsAt = new Date(Date.now() + Number(dto.gracePeriodDays || 7) * 86400000);

    const [sub, invoice] = await this.prisma.$transaction([
      this.prisma.tenantSubscription.create({
        data: {
          tenantId: dto.tenantId,
          planId: plan.id,
          billingCycle: dto.billingCycle,
          amountBilled: totalAmount,
          couponCode: dto.couponCode || null,
          studentCountBilled: Number(dto.studentCount || 0),
          addonAiCredits: Number(dto.addonAiCredits || 0),
          addonStorageGb: Number(dto.addonStorageGb || 0),
          gracePeriodEndsAt: graceEndsAt,
          status: 'ACTIVE',
          endDate,
          nextBillingDate: endDate,
        },
      }),
      this.prisma.saasInvoice.create({
        data: {
          tenantId: dto.tenantId,
          invoiceNumber: `SNX-INV-${Date.now().toString().slice(-7)}`,
          billingCycle: dto.billingCycle,
          subtotal,
          discountAmount,
          taxAmount,
          totalAmount,
          status: 'ISSUED',
          gracePeriodEndsAt: graceEndsAt,
          lineItemsJson: { basePrice, studentCharges, branchCharges, aiAddonCharges, storageAddonCharges, gstRate: '18%' },
        },
      }),
    ]);

    return { success: true, subscription: sub, invoice };
  }

  async reconcileInvoice(id: string) {
    return this.prisma.saasInvoice.update({
      where: { id },
      data: { status: 'RECONCILED', paidAt: new Date() },
    });
  }

  async getUpcomingRenewals() {
    const next14Days = new Date(Date.now() + 14 * 86400000);
    return this.prisma.tenantSubscription.findMany({
      where: { nextBillingDate: { lte: next14Days }, status: { in: ['ACTIVE', 'TRIAL', 'GRACE'] } },
      include: { tenant: { select: { name: true, slug: true } }, plan: { select: { name: true, code: true } } },
    });
  }

  async verifyInstitution(id: string, verificationStatus: 'VERIFIED' | 'REJECTED') {
    const inst = await this.prisma.institution.findUnique({ where: { id } });
    if (!inst) throw new NotFoundException('Institution not found');
    return this.prisma.institution.update({
      where: { id },
      data: { verificationStatus, onboardingStep: verificationStatus === 'VERIFIED' ? 'VERIFIED' : inst.onboardingStep },
    });
  }

  async toggleTenantSuspension(tenantId: string, suspend: boolean, reason?: string) {
    return this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        isSuspended: suspend,
        status: suspend ? 'SUSPENDED' : 'ACTIVE',
        suspendedReason: suspend ? reason || 'Suspended by SwordNex Platform Operations' : null,
      },
    });
  }

  async updateInstitutionModulesAndBranding(id: string, dto: { enabledModules?: string[]; whiteLabelName?: string; customDomain?: string }) {
    const inst = await this.prisma.institution.findUnique({ where: { id } });
    if (!inst) throw new NotFoundException('Institution not found');
    const updated = await this.prisma.institution.update({
      where: { id },
      data: {
        ...(dto.enabledModules ? { enabledModules: dto.enabledModules } : {}),
        ...(dto.whiteLabelName !== undefined ? { whiteLabelName: dto.whiteLabelName } : {}),
        ...(dto.customDomain !== undefined ? { customDomain: dto.customDomain } : {}),
      },
    });
    if (dto.customDomain) {
      await this.prisma.customDomain.upsert({
        where: { domain: dto.customDomain },
        update: { tenantId: inst.tenantId },
        create: { tenantId: inst.tenantId, domain: dto.customDomain, sslStatus: 'PENDING_DNS', verified: false },
      });
    }
    return updated;
  }

  async upsertFeatureFlag(dto: { tenantId?: string | null; key: string; enabled: boolean; notes?: string }) {
    const existing = await this.prisma.featureFlag.findFirst({
      where: { tenantId: dto.tenantId ?? null, key: dto.key },
    });
    if (existing) {
      return this.prisma.featureFlag.update({
        where: { id: existing.id },
        data: { enabled: dto.enabled, notes: dto.notes },
      });
    }
    return this.prisma.featureFlag.create({
      data: { tenantId: dto.tenantId ?? null, key: dto.key, enabled: dto.enabled, notes: dto.notes },
    });
  }

  async assignSubscription(dto: { tenantId: string; planCode: string; billingCycle: 'MONTHLY' | 'ANNUAL'; status: 'TRIAL' | 'ACTIVE' }) {
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: dto.planCode } });
    if (!plan) throw new NotFoundException('Subscription plan not found');
    const endDate = new Date(Date.now() + (dto.billingCycle === 'ANNUAL' ? 365 : 30) * 86400000);

    return this.prisma.tenantSubscription.create({
      data: {
        tenantId: dto.tenantId,
        planId: plan.id,
        billingCycle: dto.billingCycle,
        amountBilled: dto.status === 'TRIAL' ? 0 : dto.billingCycle === 'ANNUAL' ? plan.annualPrice : plan.monthlyPrice,
        status: dto.status,
        endDate,
        nextBillingDate: endDate,
      },
    });
  }

  async triggerBackup(userEmail: string, encrypt = true) {
    const backupDir = path.resolve('E:/school/backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dumpPath = path.join(backupDir, `swordnex_eduos_v2_${stamp}.dump`);
    const pgDump = 'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe';

    try {
      execFileSync(pgDump, ['-h', 'localhost', '-p', '5432', '-U', 'postgres', '-Fc', '-f', dumpPath, 'swordnex_eduos_v2'], {
        env: { ...process.env, PGPASSWORD: process.env.PGADMIN_PASSWORD || 'postgres' },
        stdio: 'pipe',
      });

      let finalFile = path.basename(dumpPath);
      let finalSize = fs.statSync(dumpPath).size;
      let isEncrypted = false;

      if (encrypt && process.env.FIELD_ENCRYPTION_KEY && /^[0-9a-fA-F]{64}$/.test(process.env.FIELD_ENCRYPTION_KEY)) {
        const rawBytes = fs.readFileSync(dumpPath);
        const key = Buffer.from(process.env.FIELD_ENCRYPTION_KEY, 'hex');
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
        const enc = Buffer.concat([cipher.update(rawBytes), cipher.final()]);
        const tag = cipher.getAuthTag();
        const encPath = `${dumpPath}.enc`;
        fs.writeFileSync(encPath, Buffer.concat([iv, tag, enc]));
        finalFile = path.basename(encPath);
        finalSize = fs.statSync(encPath).size;
        isEncrypted = true;
      }

      const record = await this.prisma.backupRecord.create({
        data: {
          fileName: finalFile,
          sizeBytes: finalSize,
          encrypted: isEncrypted,
          status: 'VERIFIED',
          triggeredBy: userEmail,
        },
      });
      return { success: true, data: record };
    } catch (e: any) {
      throw new BadRequestException(`Backup command failed: ${e.message}`);
    }
  }

  async createIncident(userEmail: string, dto: { title: string; severity?: string; category: string; description: string; tenantId?: string }) {
    return this.prisma.incidentReport.create({
      data: {
        tenantId: dto.tenantId || null,
        title: dto.title,
        severity: dto.severity || 'MEDIUM',
        category: dto.category || 'SECURITY',
        description: dto.description,
        reportedBy: userEmail,
      },
    });
  }

  async updateIncident(id: string, status: string) {
    return this.prisma.incidentReport.update({
      where: { id },
      data: { status, ...(status === 'RESOLVED' ? { resolvedAt: new Date() } : {}) },
    });
  }

  async getSecurityLogs() {
    return this.prisma.auditLog.findMany({ orderBy: { timestamp: 'desc' }, take: 200 });
  }
}
