import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';

@Injectable()
export class HigherEdCareerService {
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

  async listResearchAndAccreditation(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const filter = isSuperAdmin ? {} : { tenantId: user.tenantId };
    const [publications, accreditations] = await Promise.all([
      this.prisma.researchPublication.findMany({ where: filter, orderBy: { publishedYear: 'desc' } }),
      this.prisma.accreditationMetric.findMany({ where: filter, orderBy: { framework: 'asc' } }),
    ]);
    return { publications, accreditations };
  }

  async createPublication(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const pub = await this.prisma.researchPublication.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        title: dto.title,
        authors: dto.authors,
        journalOrConf: dto.journalOrConf,
        publishedYear: Number(dto.publishedYear || 2026),
        doi: dto.doi || null,
        grantAmount: dto.grantAmount ? Number(dto.grantAmount) : null,
      },
    });
    return { success: true, data: pub };
  }

  async createAccreditationMetric(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const metric = await this.prisma.accreditationMetric.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        framework: dto.framework || 'NAAC',
        criterion: dto.criterion,
        metricName: dto.metricName,
        score: Number(dto.score),
        maxScore: Number(dto.maxScore || 100),
        evidenceNotes: dto.evidenceNotes || null,
      },
    });
    return { success: true, data: metric };
  }

  async listPlacements(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.placementDrive.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { _count: { select: { applications: true } } },
      orderBy: { driveDate: 'desc' },
    });
  }

  async createPlacement(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const drive = await this.prisma.placementDrive.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        companyName: dto.companyName,
        jobRole: dto.jobRole,
        ctcLpa: Number(dto.ctcLpa || 6.0),
        driveDate: new Date(dto.driveDate || Date.now() + 14 * 86400000),
        eligibilityCgpa: Number(dto.eligibilityCgpa || 6.5),
        location: dto.location || 'Chennai / Hybrid',
      },
    });
    return { success: true, data: drive };
  }

  async applyToPlacement(user: any, driveId: string, studentId: string) {
    const drive = await this.prisma.placementDrive.findUnique({ where: { id: driveId } });
    if (!drive) throw new NotFoundException('Placement drive not found');
    if (user.role !== UserRole.SUPER_ADMIN && drive.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    const app = await this.prisma.placementApplication.upsert({
      where: { driveId_studentId: { driveId, studentId } },
      update: {},
      create: { tenantId: drive.tenantId, driveId, studentId },
    });
    return { success: true, data: app };
  }

  async listAlumni(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const filter = isSuperAdmin ? {} : { tenantId: user.tenantId };
    const [profiles, events] = await Promise.all([
      this.prisma.alumniProfile.findMany({ where: filter, orderBy: { graduationYear: 'desc' } }),
      this.prisma.alumniEvent.findMany({ where: filter, orderBy: { eventDate: 'desc' } }),
    ]);
    return { profiles, events };
  }

  async createAlumniProfile(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const profile = await this.prisma.alumniProfile.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        fullName: dto.fullName,
        graduationYear: Number(dto.graduationYear || 2024),
        degreeOrClass: dto.degreeOrClass,
        currentCompany: dto.currentCompany || null,
        designation: dto.designation || null,
        email: dto.email || null,
        isMentor: Boolean(dto.isMentor),
      },
    });
    return { success: true, data: profile };
  }
}
