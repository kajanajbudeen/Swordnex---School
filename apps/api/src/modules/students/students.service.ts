import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';

@Injectable()
export class StudentsService {
  constructor(private prisma: PrismaService) {}

  async findAll(user: any, query: { institutionId?: string; search?: string; classId?: string; page?: number; limit?: number }) {
    if (user.role === UserRole.SUPPORT_ADMIN) {
      throw new ForbiddenException('Support Admin role has zero access to confidential student dossiers');
    }

    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 25)));

    return this.prisma.runWithTenantRls(user.tenantId, isSuperAdmin, async (tx) => {
      const where: any = {
        ...(isSuperAdmin ? {} : { tenantId: user.tenantId }),
        ...(query.institutionId ? { institutionId: query.institutionId } : {}),
        ...(query.classId ? { classId: query.classId } : {}),
      };

      if (query.search) {
        where.OR = [
          { firstName: { contains: query.search, mode: 'insensitive' } },
          { lastName: { contains: query.search, mode: 'insensitive' } },
          { admissionNo: { contains: query.search, mode: 'insensitive' } },
          { rollNo: { contains: query.search, mode: 'insensitive' } },
        ];
      }

      if (user.role === UserRole.STUDENT) {
        where.userId = user.id;
      } else if (user.role === UserRole.PARENT) {
        where.parentLinks = { some: { parent: { userId: user.id } } };
      }

      const [items, total] = await Promise.all([
        tx.student.findMany({
          where,
          include: {
            class: true,
            section: true,
            institution: { select: { id: true, name: true, code: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        tx.student.count({ where }),
      ]);

      return { items, total, page, limit };
    });
  }

  async findOne(id: string, user: any) {
    if (user.role === UserRole.SUPPORT_ADMIN) {
      throw new ForbiddenException('Support Admin role has zero access to confidential student dossiers');
    }
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const student = await this.prisma.runWithTenantRls(user.tenantId, isSuperAdmin, async (tx) => {
      return tx.student.findUnique({
        where: { id },
        include: {
          class: true,
          section: true,
          campus: true,
          parentLinks: { include: { parent: true } },
          attendances: { take: 15, orderBy: { date: 'desc' } },
          transactions: { take: 15, orderBy: { paidAt: 'desc' } },
          examResults: { take: 10, orderBy: { publishedAt: 'desc' } },
          certificates: true,
        },
      });
    });

    if (!student) {
      throw new NotFoundException(`Student #${id} not found`);
    }
    if (!isSuperAdmin && student.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant student dossier access forbidden');
    }
    if (user.role === UserRole.STUDENT && student.userId !== user.id) {
      throw new ForbiddenException('Students may access only their own dossier');
    }
    if (user.role === UserRole.PARENT) {
      const authorized = student.parentLinks.some((pl) => pl.parent?.userId === user.id);
      if (!authorized) throw new ForbiddenException('Parent access restricted to authorized linked children');
    }

    // Field-level privacy filtering for non-finance/non-admin roles
    if (user.role === UserRole.LIBRARIAN || user.role === UserRole.TRANSPORT_MANAGER) {
      const { apaarId, abcId, emisId, transactions, ...scoped } = student as any;
      return scoped;
    }

    return student;
  }

  async create(user: any, dto: any) {
    const institutionId = dto.institutionId || user.institutionId;
    if (!institutionId) throw new BadRequestException('institutionId is required');

    const inst = await this.prisma.institution.findUnique({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');
    if (user.role !== UserRole.SUPER_ADMIN && inst.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cannot enroll student in another tenant institution');
    }

    const existing = await this.prisma.student.findUnique({ where: { admissionNo: dto.admissionNo } });
    if (existing) throw new ConflictException(`Admission number ${dto.admissionNo} already exists`);

    const student = await this.prisma.student.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        classId: dto.classId || null,
        sectionId: dto.sectionId || null,
        admissionNo: dto.admissionNo,
        rollNo: dto.rollNo || null,
        firstName: dto.firstName,
        lastName: dto.lastName,
        dateOfBirth: new Date(dto.dateOfBirth || '2012-01-01'),
        gender: dto.gender || 'OTHER',
        email: dto.email || null,
        phone: dto.phone || null,
        bloodGroup: dto.bloodGroup || null,
        guardianName: dto.guardianName || null,
        guardianPhone: dto.guardianPhone || null,
        address: dto.address || null,
        apaarId: dto.apaarId || null,
        abcId: dto.abcId || null,
        emisId: dto.emisId || null,
      },
      include: { class: true, section: true },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: inst.tenantId,
        userId: user.id,
        action: 'STUDENT_CREATED',
        entity: 'Student',
        entityId: student.id,
        details: JSON.stringify({ admissionNo: student.admissionNo }),
      },
    });

    return { success: true, data: student };
  }

  async updateStatus(id: string, user: any, status: string) {
    const existing = await this.findOne(id, user);
    const updated = await this.prisma.student.update({
      where: { id: existing.id },
      data: { status },
    });
    return { success: true, data: updated };
  }

  async generateQrIdCard(id: string, user: any) {
    const student = await this.findOne(id, user);
    const token = student.qrToken || `SNX-ID-${student.admissionNo}-${student.id.slice(0, 8).toUpperCase()}`;
    if (!student.qrToken) {
      await this.prisma.student.update({ where: { id: student.id }, data: { qrToken: token } });
    }
    return {
      success: true,
      data: {
        qrToken: token,
        admissionNo: student.admissionNo,
        fullName: `${student.firstName} ${student.lastName}`,
        className: student.class?.name || 'Unassigned',
        bloodGroup: student.bloodGroup || 'N/A',
      },
    };
  }

  async linkSiblings(user: any, studentIds: string[]) {
    if (!Array.isArray(studentIds) || studentIds.length < 2) {
      throw new BadRequestException('Provide at least two student IDs to link as siblings');
    }
    const siblingGroupId = `SIB-${Date.now().toString().slice(-6)}`;
    const res = await this.prisma.student.updateMany({
      where: {
        id: { in: studentIds },
        ...(user.role !== UserRole.SUPER_ADMIN ? { tenantId: user.tenantId } : {}),
      },
      data: { siblingGroupId },
    });
    return { success: true, siblingGroupId, linkedCount: res.count };
  }

  // Admissions CRM Pipeline
  async listAdmissions(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.runWithTenantRls(user.tenantId, isSuperAdmin, async (tx) => {
      return tx.admission.findMany({
        where: isSuperAdmin ? {} : { tenantId: user.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    });
  }

  async createAdmission(user: any, dto: any) {
    const institutionId = dto.institutionId || user.institutionId;
    if (!institutionId) throw new BadRequestException('institutionId is required');
    const inst = await this.prisma.institution.findUnique({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');
    if (user.role !== UserRole.SUPER_ADMIN && inst.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }

    const appNo = `ADM-${Date.now().toString().slice(-6)}`;
    const admission = await this.prisma.admission.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        applicationNumber: appNo,
        candidateName: dto.candidateName,
        email: dto.email,
        phone: dto.phone,
        gender: dto.gender || 'OTHER',
        applyingFor: dto.applyingFor || 'Grade 10',
        guardianName: dto.guardianName || null,
        guardianPhone: dto.guardianPhone || null,
        stage: dto.stage || 'INQUIRY',
        notes: dto.notes || null,
      },
    });
    return { success: true, data: admission };
  }

  async advanceAdmissionStage(id: string, user: any, stage: string, classId?: string) {
    const admission = await this.prisma.admission.findUnique({ where: { id } });
    if (!admission) throw new NotFoundException('Admission application not found');
    if (user.role !== UserRole.SUPER_ADMIN && admission.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }

    const updated = await this.prisma.admission.update({
      where: { id },
      data: { stage },
    });

    if (stage === 'ENROLLED') {
      const parts = admission.candidateName.trim().split(/\s+/);
      const firstName = parts[0] || admission.candidateName;
      const lastName = parts.slice(1).join(' ') || '-';
      const admNo = `SN-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
      const student = await this.prisma.student.create({
        data: {
          tenantId: admission.tenantId,
          institutionId: admission.institutionId,
          classId: classId || null,
          admissionNo: admNo,
          firstName,
          lastName,
          dateOfBirth: admission.dob || new Date('2011-01-01'),
          gender: admission.gender || 'OTHER',
          email: admission.email,
          phone: admission.phone,
          guardianName: admission.guardianName,
          guardianPhone: admission.guardianPhone,
          status: 'ACTIVE',
        },
      });
      return { success: true, data: { admission: updated, enrolledStudent: student } };
    }

    return { success: true, data: updated };
  }
}
