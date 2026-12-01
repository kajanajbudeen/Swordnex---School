import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';

@Injectable()
export class HrService {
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

  async listStaff(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.staff.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createStaff(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const staff = await this.prisma.staff.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        employeeId: dto.employeeId || `EMP-${Date.now().toString().slice(-5)}`,
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email.toLowerCase().trim(),
        phone: dto.phone || null,
        designation: dto.designation,
        department: dto.department || null,
        baseSalary: Number(dto.baseSalary || 35000),
        jurisdiction: dto.jurisdiction || 'IN-TN',
      },
    });
    return { success: true, data: staff };
  }

  async listPayrollRules(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.payrollRule.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  async createPayrollRule(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const rule = await this.prisma.payrollRule.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        name: dto.name,
        jurisdiction: dto.jurisdiction,
        effectiveFrom: new Date(dto.effectiveFrom),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        eligibilityCriteria: dto.eligibilityCriteria || {},
        components: dto.components || [],
        isActive: dto.isActive !== false,
      },
    });
    return { success: true, data: rule };
  }

  async listLeaves(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.leaveRequest.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { staff: { select: { firstName: true, lastName: true, employeeId: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createLeave(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const leave = await this.prisma.leaveRequest.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        staffId: dto.staffId,
        leaveType: dto.leaveType || 'CASUAL',
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        reason: dto.reason,
      },
    });
    return { success: true, data: leave };
  }

  async listPayrollRuns(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.payrollRun.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { payslips: { include: { staff: { select: { firstName: true, lastName: true, employeeId: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Executes payroll strictly using configurable PayrollRule records matched by jurisdiction,
   * effective date range, and staff salary eligibility rather than universal hardcoded statutory percentages.
   */
  async runPayroll(user: any, dto: { institutionId?: string; monthYear: string; jurisdiction?: string }) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const runDate = new Date(`${dto.monthYear}-01T00:00:00Z`);

    const staffList = await this.prisma.staff.findMany({
      where: { institutionId: inst.id, status: 'ACTIVE' },
    });
    if (staffList.length === 0) throw new BadRequestException('No active staff found');

    const rules = await this.prisma.payrollRule.findMany({
      where: {
        institutionId: inst.id,
        isActive: true,
        effectiveFrom: { lte: runDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: runDate } }],
      },
    });

    let totalGross = 0;
    let totalNet = 0;
    const payslipPayloads: any[] = [];

    for (const member of staffList) {
      const basic = Number(member.baseSalary);
      const staffJur = dto.jurisdiction || member.jurisdiction;
      const rule = rules.find((r) => r.jurisdiction === staffJur) || rules[0];

      let allowances = 0;
      let deductions = 0;
      const breakdown: any[] = [];

      if (rule) {
        const criteria: any = rule.eligibilityCriteria || {};
        const minSal = Number(criteria.minBaseSalary ?? 0);
        const maxSal = Number(criteria.maxBaseSalary ?? Number.MAX_SAFE_INTEGER);

        if (basic >= minSal && basic <= maxSal) {
          const components: any[] = Array.isArray(rule.components) ? (rule.components as any[]) : [];
          for (const c of components) {
            if (c.type === 'ALLOWANCE') {
              const amt = c.calcType === 'PERCENT_OF_BASIC' ? (basic * Number(c.value)) / 100 : Number(c.value);
              allowances += amt;
              breakdown.push({ code: c.code, type: 'ALLOWANCE', amount: Number(amt.toFixed(2)) });
            }
          }
          const gross = basic + allowances;
          for (const c of components) {
            if (c.type === 'DEDUCTION') {
              if (c.maxEligibleGross !== undefined && gross > Number(c.maxEligibleGross)) continue;
              if (c.minEligibleGross !== undefined && gross < Number(c.minEligibleGross)) continue;
              let amt = 0;
              if (c.calcType === 'PERCENT_OF_BASIC') amt = (basic * Number(c.value)) / 100;
              else if (c.calcType === 'PERCENT_OF_GROSS') amt = (gross * Number(c.value)) / 100;
              else amt = Number(c.value);
              if (c.capAmount !== undefined && amt > Number(c.capAmount)) amt = Number(c.capAmount);
              deductions += amt;
              breakdown.push({ code: c.code, type: 'DEDUCTION', amount: Number(amt.toFixed(2)) });
            }
          }
        }
      }

      const grossPay = basic + allowances;
      const netPay = grossPay - deductions;
      totalGross += grossPay;
      totalNet += netPay;
      payslipPayloads.push({
        staffId: member.id,
        basicPay: basic,
        allowances: Number(allowances.toFixed(2)),
        deductions: Number(deductions.toFixed(2)),
        netPay: Number(netPay.toFixed(2)),
        breakdownJson: { jurisdiction: staffJur, ruleApplied: rule?.name || 'BASE_ONLY', items: breakdown },
      });
    }

    const run = await this.prisma.payrollRun.upsert({
      where: { institutionId_monthYear: { institutionId: inst.id, monthYear: dto.monthYear } },
      update: {
        totalGross: Number(totalGross.toFixed(2)),
        totalNet: Number(totalNet.toFixed(2)),
      },
      create: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        monthYear: dto.monthYear,
        ruleId: rules[0]?.id || null,
        totalGross: Number(totalGross.toFixed(2)),
        totalNet: Number(totalNet.toFixed(2)),
        payslips: { create: payslipPayloads },
      },
      include: { payslips: true },
    });

    return { success: true, data: run };
  }
}
