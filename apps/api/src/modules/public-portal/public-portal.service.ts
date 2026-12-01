import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PublicPortalService {
  constructor(private prisma: PrismaService) {}

  async listPublicInstitutions() {
    return this.prisma.institution.findMany({
      where: { isSuspended: false },
      select: {
        id: true,
        name: true,
        code: true,
        slug: true,
        category: true,
        type: true,
        boardType: true,
        city: true,
        state: true,
        primaryColor: true,
        whiteLabelName: true,
        verificationStatus: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async getPortalBySlug(slugOrCode: string) {
    const inst = await this.prisma.institution.findFirst({
      where: {
        OR: [{ slug: slugOrCode }, { code: slugOrCode }],
        isSuspended: false,
      },
      select: {
        id: true,
        name: true,
        code: true,
        slug: true,
        category: true,
        type: true,
        boardType: true,
        address: true,
        city: true,
        state: true,
        phone: true,
        email: true,
        website: true,
        primaryColor: true,
        whiteLabelName: true,
        verificationStatus: true,
        announcements: {
          where: { isPublic: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: { id: true, title: true, body: true, createdAt: true },
        },
        courses: {
          select: { id: true, name: true, code: true, degreeType: true, totalSemesters: true },
        },
      },
    });

    if (!inst) throw new NotFoundException(`Public portal '${slugOrCode}' not found`);
    return inst;
  }

  async submitPublicInquiry(slugOrCode: string, dto: { candidateName: string; email: string; phone: string; applyingFor: string; notes?: string }) {
    const inst = await this.prisma.institution.findFirst({
      where: { OR: [{ slug: slugOrCode }, { code: slugOrCode }], isSuspended: false },
    });
    if (!inst) throw new NotFoundException('Institution not found');

    const admission = await this.prisma.admission.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        applicationNumber: `PUB-${Date.now().toString().slice(-6)}`,
        candidateName: dto.candidateName,
        email: dto.email,
        phone: dto.phone,
        applyingFor: dto.applyingFor || 'General Admission',
        notes: dto.notes || null,
        stage: 'INQUIRY',
      },
    });

    return {
      success: true,
      data: { applicationNumber: admission.applicationNumber, stage: admission.stage },
      message: 'Public admission inquiry submitted to institution CRM.',
    };
  }

  async verifyCertificate(hash: string) {
    const cert = await this.prisma.certificateRecord.findUnique({
      where: { verificationHash: hash },
      include: {
        student: { select: { firstName: true, lastName: true, admissionNo: true } },
        institution: { select: { name: true, code: true } },
      },
    });
    if (!cert) throw new NotFoundException('Certificate verification hash not found');
    return { valid: true, certificate: cert };
  }
}
