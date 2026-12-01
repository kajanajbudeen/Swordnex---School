import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';
import * as crypto from 'crypto';
import { verifyHmacSha256 } from '../../common/crypto/security.util';

@Injectable()
export class FinanceService {
  constructor(private prisma: PrismaService) {}

  private resolveInstitutionId(user: any, requested?: string): string {
    const id = requested || user.institutionId;
    if (!id) throw new BadRequestException('institutionId is required');
    return id;
  }

  private async verifyInstitution(institutionId: string, user: any) {
    const inst = await this.prisma.institution.findUnique({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');
    if (user.role !== UserRole.SUPER_ADMIN && inst.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    return inst;
  }

  private estimateGatewayCharges(gateway: string, paymentMethod: string, amount: number): number {
    // Realistic fee policy: gateway/MDR/platform fees vary by payment rail and contract; never claim all UPI/gateway txns are universally free.
    if (gateway === 'MANUAL') return 0;
    if (paymentMethod === 'UPI') return Number((amount * 0.002).toFixed(2)); // illustrative merchant convenience/settlement fee if applicable
    return Number((amount * 0.02).toFixed(2));
  }

  async listFeeStructures(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.feeStructure.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { academicYear: true, _count: { select: { transactions: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createFeeStructure(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    let academicYearId = dto.academicYearId;
    if (!academicYearId) {
      const ay = await this.prisma.academicYear.findFirst({ where: { institutionId: inst.id } });
      if (!ay) throw new BadRequestException('No academic year configured for institution');
      academicYearId = ay.id;
    }

    const fs = await this.prisma.feeStructure.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        academicYearId,
        name: dto.name,
        category: dto.category || 'TUITION',
        totalAmount: Number(dto.totalAmount),
        dueDate: new Date(dto.dueDate || '2026-08-31'),
        frequency: dto.frequency || 'ANNUAL',
      },
    });
    return { success: true, data: fs };
  }

  async listTransactions(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.feeTransaction.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: {
        student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
        feeStructure: { select: { id: true, name: true } },
      },
      orderBy: { paidAt: 'desc' },
      take: 100,
    });
  }

  async createGatewayOrder(
    user: any,
    dto: { institutionId?: string; studentId: string; feeStructureId: string; amount: number; gateway: 'RAZORPAY' | 'CASHFREE'; paymentMethod?: string },
  ) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const student = await this.prisma.student.findUnique({ where: { id: dto.studentId } });
    if (!student || student.tenantId !== inst.tenantId) {
      throw new NotFoundException('Student not found in this institution');
    }

    const amount = Number(dto.amount);
    if (!(amount > 0)) throw new BadRequestException('Amount must be positive');

    const gateway = dto.gateway || 'RAZORPAY';
    const estimatedFee = this.estimateGatewayCharges(gateway, dto.paymentMethod || 'ONLINE', amount);
    const hasLiveCredentials =
      gateway === 'RAZORPAY'
        ? Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
        : Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY);

    if (!hasLiveCredentials && (process.env.NODE_ENV === 'production' || process.env.REQUIRE_LIVE_GATEWAY === 'true')) {
      throw new ServiceUnavailableException(
        `BLOCKED_CREDENTIALS: ${gateway} live/sandbox merchant credentials are required in production; fallback orders disabled.`,
      );
    }

    const orderId = `${gateway === 'RAZORPAY' ? 'order_rzp' : 'cf_order'}_${crypto.randomBytes(8).toString('hex')}`;

    const order = await this.prisma.paymentOrder.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        studentId: student.id,
        feeStructureId: dto.feeStructureId,
        gateway,
        orderId,
        amount,
        estimatedFee,
        status: 'CREATED',
        metadata: {
          mode: hasLiveCredentials ? 'GATEWAY_SANDBOX_OR_LIVE' : 'LOCAL_SANDBOX_SIMULATION',
          productionPayable: hasLiveCredentials,
          credentialBlocker: hasLiveCredentials ? null : `${gateway} API keys not set in environment`,
        },
      },
    });

    return {
      success: true,
      data: order,
      disclosure: 'Payment gateway / MDR charges depend on merchant plan and payment rail.',
    };
  }

  private async postBalancedFeeJournal(tx: any, tenantId: string, institutionId: string, amount: number, gatewayFee: number, receiptNo: string) {
    const assetAcc = await tx.chartOfAccount.findFirst({ where: { institutionId, accountType: 'ASSET' } });
    const revAcc = await tx.chartOfAccount.findFirst({ where: { institutionId, accountType: 'REVENUE' } });
    if (!assetAcc || !revAcc) return null;

    const voucherNumber = `JV-${Date.now().toString().slice(-8)}`;
    const items: any[] = [
      { accountId: assetAcc.id, debit: amount, credit: 0 },
      { accountId: revAcc.id, debit: 0, credit: amount },
    ];

    if (gatewayFee > 0) {
      const expAcc = await tx.chartOfAccount.findFirst({ where: { institutionId, accountType: 'EXPENSE' } });
      if (expAcc) {
        items.push({ accountId: expAcc.id, debit: gatewayFee, credit: 0 });
        items.push({ accountId: assetAcc.id, debit: 0, credit: gatewayFee });
      }
    }

    const je = await tx.journalEntry.create({
      data: {
        tenantId,
        institutionId,
        voucherNumber,
        narration: `Fee collection receipt ${receiptNo}`,
        reference: receiptNo,
        status: 'POSTED',
        items: { create: items },
      },
    });

    await tx.chartOfAccount.update({
      where: { id: assetAcc.id },
      data: { balance: { increment: amount - gatewayFee } },
    });
    await tx.chartOfAccount.update({
      where: { id: revAcc.id },
      data: { balance: { increment: amount } },
    });

    return je;
  }

  async collectPayment(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const idempotencyKey = dto.idempotencyKey || `manual-${crypto.randomUUID()}`;

    const existing = await this.prisma.feeTransaction.findUnique({ where: { idempotencyKey } });
    if (existing) {
      return { success: true, idempotentReplay: true, data: existing };
    }

    const amount = Number(dto.amount);
    if (!(amount > 0)) throw new BadRequestException('Amount must be positive');
    const gateway = dto.gateway || 'MANUAL';
    const paymentMethod = dto.paymentMethod || 'UPI';
    const gatewayFee = this.estimateGatewayCharges(gateway, paymentMethod, amount);
    const receiptNumber = `RCPT-${Date.now().toString().slice(-7)}`;

    const txResult = await this.prisma.$transaction(async (tx) => {
      const created = await tx.feeTransaction.create({
        data: {
          tenantId: inst.tenantId,
          institutionId: inst.id,
          studentId: dto.studentId,
          feeStructureId: dto.feeStructureId,
          amount,
          gatewayFee,
          paymentMethod,
          gateway,
          idempotencyKey,
          transactionRef: dto.transactionRef || null,
          receiptNumber,
          status: 'COMPLETED',
        },
      });

      await this.postBalancedFeeJournal(tx, inst.tenantId, inst.id, amount, gatewayFee, receiptNumber);
      return created;
    });

    return { success: true, data: txResult };
  }

  async processWebhook(
    gateway: 'RAZORPAY' | 'CASHFREE',
    rawBody: string,
    signature: string,
    payload: any,
  ) {
    const isProd = process.env.NODE_ENV === 'production';
    const secret =
      gateway === 'RAZORPAY'
        ? process.env.RAZORPAY_WEBHOOK_SECRET || (isProd ? '' : process.env.JWT_ACCESS_SECRET || 'sandbox-webhook-secret')
        : process.env.CASHFREE_WEBHOOK_SECRET || (isProd ? '' : process.env.JWT_ACCESS_SECRET || 'sandbox-webhook-secret');

    if (!secret) {
      throw new ServiceUnavailableException(`BLOCKED_CREDENTIALS: ${gateway}_WEBHOOK_SECRET must be configured in production`);
    }

    const signatureOk = verifyHmacSha256(rawBody, signature, secret);
    if (!signatureOk) {
      throw new BadRequestException(`Invalid ${gateway} webhook signature`);
    }

    const eventId = payload.eventId || payload.id || `${gateway}_${payload.orderId}`;
    const existingEvent = await this.prisma.webhookEvent.findUnique({ where: { eventId } });
    if (existingEvent && existingEvent.processed) {
      return { success: true, idempotentReplay: true, eventId };
    }

    const order = await this.prisma.paymentOrder.findUnique({ where: { orderId: payload.orderId } });
    if (!order) {
      throw new NotFoundException(`PaymentOrder ${payload.orderId} not found`);
    }
    const meta: any = order.metadata || {};
    if (isProd && meta.productionPayable === false) {
      throw new ForbiddenException('Local fallback sandbox payment orders cannot be settled in production');
    }

    const receiptNumber = `RCPT-${gateway.slice(0, 3)}-${Date.now().toString().slice(-6)}`;

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.webhookEvent.upsert({
        where: { eventId },
        update: { processed: true, signatureOk: true },
        create: { gateway, eventId, eventType: payload.event || 'payment.captured', signatureOk: true, processed: true, payload },
      });

      await tx.paymentOrder.update({ where: { id: order.id }, data: { status: 'PAID' } });

      const txn = await tx.feeTransaction.upsert({
        where: { idempotencyKey: `webhook_${eventId}` },
        update: {},
        create: {
          tenantId: order.tenantId,
          institutionId: order.institutionId,
          studentId: order.studentId,
          feeStructureId: order.feeStructureId,
          amount: order.amount,
          gatewayFee: order.estimatedFee,
          paymentMethod: payload.method || 'UPI',
          gateway,
          gatewayOrderId: order.orderId,
          gatewayPaymentId: payload.paymentId || `pay_${crypto.randomBytes(6).toString('hex')}`,
          idempotencyKey: `webhook_${eventId}`,
          receiptNumber,
          status: 'COMPLETED',
        },
      });

      await this.postBalancedFeeJournal(tx, order.tenantId, order.institutionId, Number(order.amount), Number(order.estimatedFee), receiptNumber);
      return txn;
    });

    return { success: true, data: result };
  }

  async refundTransaction(user: any, id: string, dto: { refundAmount: number; reason: string }) {
    const txn = await this.prisma.feeTransaction.findUnique({ where: { id } });
    if (!txn) throw new NotFoundException('Transaction not found');
    if (user.role !== UserRole.SUPER_ADMIN && txn.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant refund denied');
    }

    const refundAmount = Number(dto.refundAmount);
    if (!(refundAmount > 0) || refundAmount > Number(txn.amount)) {
      throw new BadRequestException('Invalid refund amount');
    }

    const updated = await this.prisma.feeTransaction.update({
      where: { id },
      data: {
        refundAmount,
        refundReason: dto.reason,
        status: refundAmount === Number(txn.amount) ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
      },
    });
    return { success: true, data: updated };
  }

  async reconcileTransaction(user: any, id: string) {
    const txn = await this.prisma.feeTransaction.findUnique({ where: { id } });
    if (!txn) throw new NotFoundException('Transaction not found');
    if (user.role !== UserRole.SUPER_ADMIN && txn.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    const updated = await this.prisma.feeTransaction.update({
      where: { id },
      data: { reconciled: true, reconciledAt: new Date() },
    });
    return { success: true, data: updated };
  }

  // ---- Double-Entry Accounting & Financial Reports ----
  async listAccounts(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.chartOfAccount.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { accountCode: 'asc' },
    });
  }

  async createJournalEntry(user: any, dto: { institutionId?: string; narration: string; items: Array<{ accountId: string; debit: number; credit: number }> }) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const totalDebit = dto.items.reduce((s, i) => s + Number(i.debit || 0), 0);
    const totalCredit = dto.items.reduce((s, i) => s + Number(i.credit || 0), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.01 || totalDebit <= 0) {
      throw new BadRequestException('Double-entry voucher must balance (total debit must equal total credit > 0)');
    }

    const voucherNumber = `JV-${Date.now().toString().slice(-8)}`;
    const entry = await this.prisma.journalEntry.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        voucherNumber,
        narration: dto.narration,
        status: 'POSTED',
        items: {
          create: dto.items.map((i) => ({
            accountId: i.accountId,
            debit: Number(i.debit || 0),
            credit: Number(i.credit || 0),
          })),
        },
      },
      include: { items: { include: { account: true } } },
    });

    return { success: true, data: entry };
  }

  async getTrialBalance(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const accounts = await this.prisma.chartOfAccount.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { journalItems: true },
      orderBy: { accountCode: 'asc' },
    });

    const rows = accounts.map((a) => {
      const debit = a.journalItems.reduce((s, ji) => s + Number(ji.debit), 0);
      const credit = a.journalItems.reduce((s, ji) => s + Number(ji.credit), 0);
      return {
        accountCode: a.accountCode,
        accountName: a.accountName,
        accountType: a.accountType,
        debit: Number(debit.toFixed(2)),
        credit: Number(credit.toFixed(2)),
        netBalance: Number((debit - credit).toFixed(2)),
      };
    });

    const totalDebit = Number(rows.reduce((s, r) => s + r.debit, 0).toFixed(2));
    const totalCredit = Number(rows.reduce((s, r) => s + r.credit, 0).toFixed(2));

    return {
      rows,
      totalDebit,
      totalCredit,
      isBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
    };
  }

  async getBalanceSheet(user: any) {
    const tb = await this.getTrialBalance(user);
    const assets = tb.rows.filter((r) => r.accountType === 'ASSET');
    const liabilities = tb.rows.filter((r) => r.accountType === 'LIABILITY');
    const equity = tb.rows.filter((r) => r.accountType === 'EQUITY');
    const revenue = tb.rows.filter((r) => r.accountType === 'REVENUE');
    const expenses = tb.rows.filter((r) => r.accountType === 'EXPENSE');

    const totalAssets = assets.reduce((s, r) => s + (r.debit - r.credit), 0);
    const totalLiabilities = liabilities.reduce((s, r) => s + (r.credit - r.debit), 0);
    const totalRevenue = revenue.reduce((s, r) => s + (r.credit - r.debit), 0);
    const totalExpenses = expenses.reduce((s, r) => s + (r.debit - r.credit), 0);
    const netSurplus = totalRevenue - totalExpenses;
    const totalEquityAndSurplus = equity.reduce((s, r) => s + (r.credit - r.debit), 0) + netSurplus;

    return {
      assets,
      liabilities,
      equity,
      summary: {
        totalAssets: Number(totalAssets.toFixed(2)),
        totalLiabilities: Number(totalLiabilities.toFixed(2)),
        netSurplus: Number(netSurplus.toFixed(2)),
        totalEquityAndSurplus: Number(totalEquityAndSurplus.toFixed(2)),
      },
    };
  }
}
