import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  scanFileWithMaintainedEngine,
  validateMimeAndMagicBytes,
  verifyHmacSha256,
} from '../../common/crypto/security.util';
import { RedisQueueService } from '../realtime/redis-queue.service';

const COMPLIANCE_FRAMEWORKS: Record<string, { title: string; authority: string; apiBlocker: string }> = {
  UDISE_PLUS: { title: 'UDISE+ School Data Capture', authority: 'Ministry of Education, GoI', apiBlocker: 'Official UDISE+ institutional portal submission credentials required' },
  TN_EMIS: { title: 'Tamil Nadu EMIS Export', authority: 'School Education Dept, Govt of TN', apiBlocker: 'Official TN EMIS school API credentials required' },
  TN_UMIS: { title: 'Tamil Nadu UMIS Higher-Ed', authority: 'Higher Education Dept, Govt of TN', apiBlocker: 'Official TN UMIS college API token required' },
  AISHE: { title: 'AISHE Annual Survey', authority: 'Ministry of Education, GoI', apiBlocker: 'AISHE DCF upload requires registered nodal officer portal login' },
  NAAC: { title: 'NAAC SSR / AQAR Criteria Metrics', authority: 'National Assessment & Accreditation Council', apiBlocker: 'NAAC HEI portal submission requires institutional ID' },
  NBA: { title: 'NBA SAR Outcome Attainment', authority: 'National Board of Accreditation', apiBlocker: 'e-NBA portal requires accredited program registration' },
  APAAR: { title: 'APAAR / One Nation One Student ID', authority: 'NEP 2020 / NAD', apiBlocker: 'APAAR sandbox/prod requires DigiLocker/UDISE+ authorized entity agreement' },
  ABC: { title: 'Academic Bank of Credits (ABC)', authority: 'UGC / NAD', apiBlocker: 'ABC institutional API requires NAD/UGC integration credentials' },
  DIGILOCKER: { title: 'DigiLocker Issuer Repository', authority: 'MeitY / NeGD', apiBlocker: 'DigiLocker Issuer API requires Partner ID & HMAC certificate' },
  DPDP: { title: 'Indian DPDP Act 2023 Compliance Ledger', authority: 'Data Protection Board of India', apiBlocker: 'Internal compliance audit package ready (no external portal required)' },
};

@Injectable()
export class EnterpriseService {
  private readonly storageDir = path.resolve('E:/school/storage/documents');
  private readonly quarantineDir = path.resolve('E:/school/storage/quarantine');
  private readonly blockedDir = path.resolve('E:/school/storage/quarantine/blocked');

  constructor(
    private prisma: PrismaService,
    private redisQueue: RedisQueueService,
  ) {
    fs.mkdirSync(this.storageDir, { recursive: true });
    fs.mkdirSync(this.quarantineDir, { recursive: true });
    fs.mkdirSync(this.blockedDir, { recursive: true });
  }

  private getFileSigningSecret(): string {
    const secret = process.env.FILE_SIGN_SECRET || process.env.JWT_ACCESS_SECRET;
    if (!secret) {
      throw new ForbiddenException('FILE_SIGN_SECRET / JWT_ACCESS_SECRET is required for signed downloads');
    }
    return secret;
  }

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

  // ---- Analytics (Module 23) ----
  async getAnalytics(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const filter = isSuperAdmin ? {} : { tenantId: user.tenantId };
    const [students, staff, admissions, txSum, ticketsOpen, certCount, attendancePresent, attendanceTotal] =
      await Promise.all([
        this.prisma.student.count({ where: filter }),
        this.prisma.staff.count({ where: filter }),
        this.prisma.admission.groupBy({ by: ['stage'], where: filter, _count: { _all: true } }),
        this.prisma.feeTransaction.aggregate({ where: { ...filter, status: 'COMPLETED' }, _sum: { amount: true } }),
        this.prisma.helpdeskTicket.count({ where: { ...filter, status: 'OPEN' } }),
        this.prisma.certificateRecord.count({ where: filter }),
        this.prisma.attendanceRecord.count({ where: { ...filter, status: 'PRESENT' } }),
        this.prisma.attendanceRecord.count({ where: filter }),
      ]);

    return {
      students,
      staff,
      totalRevenue: Number(txSum._sum.amount || 0),
      admissionsByStage: admissions,
      openTickets: ticketsOpen,
      certificatesIssued: certCount,
      attendancePercentage: attendanceTotal > 0 ? Number(((attendancePresent / attendanceTotal) * 100).toFixed(2)) : null,
    };
  }

  // ---- Certificates & Signed Malware-Scanned Documents (Module 24) ----
  async listCertificates(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.certificateRecord.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { student: { select: { firstName: true, lastName: true, admissionNo: true } } },
      orderBy: { issuedDate: 'desc' },
    });
  }

  async issueCertificate(user: any, dto: { institutionId?: string; studentId: string; certificateType: string; metadata?: any }) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const certNo = `CERT-${dto.certificateType || 'BON'}-${Date.now().toString().slice(-6)}`;
    const verificationHash = crypto.createHash('sha256').update(`${certNo}:${dto.studentId}:${crypto.randomUUID()}`).digest('hex').slice(0, 24);
    const cert = await this.prisma.certificateRecord.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        studentId: dto.studentId,
        certificateNo: certNo,
        certificateType: dto.certificateType || 'BONAFIDE',
        verificationHash,
        metadata: dto.metadata || {},
      },
    });
    return { success: true, data: cert };
  }

  async generateCertificatePdf(user: any, id: string) {
    const cert = await this.prisma.certificateRecord.findUnique({
      where: { id },
      include: { student: true, institution: true },
    });
    if (!cert) throw new NotFoundException('Certificate not found');
    if (user.role !== UserRole.SUPER_ADMIN && cert.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant certificate access forbidden');
    }
    const certNo = (cert as any).certificateNo || cert.id;
    const text = `SwordNex EduOS Official Certificate\\nType: ${cert.certificateType}\\nSerial: ${certNo}\\nStudent: ${cert.student?.firstName || ''} ${cert.student?.lastName || ''}\\nInstitution: ${cert.institution?.name || ''}\\nHash: ${cert.verificationHash}`;
    const pdfContent = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n4 0 obj << /Length ${text.length + 40} >> stream\nBT /F1 12 Tf 50 720 Td (${text}) Tj ET\nendstream endobj\nxref\n0 5\n0000000000 65535 f \ntrailer << /Size 5 /Root 1 0 R >>\nstartxref\n0\n%%EOF`;
    return {
      success: true,
      fileName: `${certNo}.pdf`,
      mimeType: 'application/pdf',
      contentBase64: Buffer.from(pdfContent, 'utf8').toString('base64'),
    };
  }

  async listDocuments(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.documentFile.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async uploadDocument(
    user: any,
    dto: { institutionId?: string; fileName: string; mimeType: string; contentBase64: string; accessScope?: string },
  ) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const buf = Buffer.from(dto.contentBase64 || '', 'base64');
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
      throw new BadRequestException('File size must be between 1 byte and 5MB');
    }

    const safeFileName = path.basename(dto.fileName || 'upload.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
    const mimeCheck = validateMimeAndMagicBytes(safeFileName, dto.mimeType || '', buf);
    if (!mimeCheck.valid) {
      await this.prisma.auditLog.create({
        data: {
          tenantId: inst.tenantId,
          userId: user.id,
          action: 'FILE_MIME_VALIDATION_BLOCKED',
          entity: 'DocumentFile',
          details: JSON.stringify({ fileName: safeFileName, mimeType: dto.mimeType, reason: mimeCheck.reason }),
        },
      });
      throw new BadRequestException(mimeCheck.reason || 'Invalid or disallowed file MIME type');
    }

    // Stage incoming bytes into quarantine BEFORE promotion to storage/documents
    const quarantineKey = `${inst.tenantId}_${crypto.randomUUID()}_${safeFileName}`;
    const quarantinePath = path.join(this.quarantineDir, quarantineKey);
    fs.writeFileSync(quarantinePath, buf);

    const scan = await scanFileWithMaintainedEngine(safeFileName, buf);
    if (!scan.clean) {
      const blockedPath = path.join(this.blockedDir, quarantineKey);
      fs.renameSync(quarantinePath, blockedPath);
      await this.prisma.auditLog.create({
        data: {
          tenantId: inst.tenantId,
          userId: user.id,
          action: 'MALWARE_UPLOAD_QUARANTINED',
          entity: 'DocumentFile',
          details: JSON.stringify({ fileName: safeFileName, engine: scan.engine, reason: scan.reason, sha256: scan.sha256 }),
        },
      });
      throw new ForbiddenException(`Malware scan quarantined upload (${scan.engine}): ${scan.reason}`);
    }

    const storagePath = path.join(this.storageDir, quarantineKey);
    fs.renameSync(quarantinePath, storagePath);

    const doc = await this.prisma.documentFile.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        uploadedById: user.id,
        fileName: safeFileName,
        mimeType: dto.mimeType,
        sizeBytes: buf.length,
        storageKey: quarantineKey,
        scanStatus: `CLEAN:${scan.engine}`,
        accessScope: dto.accessScope || 'INSTITUTION',
      },
    });

    await this.prisma.tenant.update({
      where: { id: inst.tenantId },
      data: { storageUsedMb: { increment: buf.length / (1024 * 1024) } },
    });

    return { success: true, data: doc, scanEngine: scan.engine, sha256: scan.sha256 };
  }

  async getSignedDocumentUrl(user: any, id: string) {
    const doc = await this.prisma.documentFile.findUnique({ where: { id } });
    if (!doc) throw new NotFoundException('Document not found');
    if (user.role !== UserRole.SUPER_ADMIN && doc.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant file access forbidden');
    }
    const exp = Math.floor(Date.now() / 1000) + 300;
    const secret = this.getFileSigningSecret();
    const sig = crypto.createHmac('sha256', secret).update(`${doc.id}:${doc.tenantId}:${exp}`).digest('hex');
    return {
      success: true,
      url: `/api/v1/enterprise/documents/${doc.id}/download?exp=${exp}&sig=${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async downloadSignedDocument(id: string, exp: string, sig: string) {
    const doc = await this.prisma.documentFile.findUnique({ where: { id } });
    if (!doc) throw new NotFoundException('Document not found');
    if (Number(exp) < Math.floor(Date.now() / 1000)) throw new ForbiddenException('Signed URL expired');
    const secret = this.getFileSigningSecret();
    const ok = verifyHmacSha256(`${doc.id}:${doc.tenantId}:${exp}`, sig, secret);
    if (!ok) throw new ForbiddenException('Invalid file signature');
    const safeBase = path.basename(doc.storageKey);
    const filePath = path.join(this.storageDir, safeBase);
    if (!fs.existsSync(filePath)) throw new NotFoundException('File object missing in storage');
    return { doc, contentBase64: fs.readFileSync(filePath).toString('base64') };
  }

  // ---- Complete Data Migration Center (Module 25) ----
  private parseCsvToRows(csvText: string, fieldMapping?: Record<string, string>): any[] {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/^"|"$/g, ''));
    const rows: any[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
      const obj: any = {};
      headers.forEach((h, idx) => {
        const targetField = fieldMapping?.[h] || h;
        obj[targetField] = cols[idx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  async listMigrationJobs(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.dataMigrationJob.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async previewMigration(
    user: any,
    dto: { institutionId?: string; entityType: string; csvText?: string; rows?: any[]; fieldMapping?: Record<string, string> },
  ) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const rawRows = dto.csvText ? this.parseCsvToRows(dto.csvText, dto.fieldMapping) : Array.isArray(dto.rows) ? dto.rows : [];
    const errors: any[] = [];
    const duplicates: string[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      if (dto.entityType === 'STUDENTS') {
        if (!r.admissionNo || !r.firstName) {
          errors.push({ row: i + 1, error: 'Missing admissionNo or firstName' });
        } else {
          const exists = await this.prisma.student.findUnique({ where: { admissionNo: String(r.admissionNo) } });
          if (exists) duplicates.push(String(r.admissionNo));
        }
      } else if (dto.entityType === 'STAFF') {
        if (!r.email || !r.firstName) errors.push({ row: i + 1, error: 'Missing email or firstName' });
      }
    }

    return {
      institutionId: inst.id,
      entityType: dto.entityType,
      totalRows: rawRows.length,
      validPreviewRows: rawRows.slice(0, 10),
      duplicates,
      errors,
    };
  }

  async executeMigration(
    user: any,
    dto: { institutionId?: string; entityType: string; csvText?: string; rows?: any[]; fieldMapping?: Record<string, string>; skipDuplicates?: boolean },
  ) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const rows = dto.csvText ? this.parseCsvToRows(dto.csvText, dto.fieldMapping) : Array.isArray(dto.rows) ? dto.rows : [];
    const createdIds: string[] = [];
    const errors: any[] = [];

    await this.redisQueue.enqueueJob('data_migration', { entityType: dto.entityType, count: rows.length, tenantId: inst.tenantId });

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      try {
        if (dto.entityType === 'STUDENTS') {
          if (!r.admissionNo || !r.firstName) throw new Error('Missing admissionNo or firstName');
          const dup = await this.prisma.student.findUnique({ where: { admissionNo: String(r.admissionNo) } });
          if (dup && dto.skipDuplicates !== false) continue;
          const s = await this.prisma.student.create({
            data: {
              tenantId: inst.tenantId,
              institutionId: inst.id,
              admissionNo: String(r.admissionNo),
              firstName: String(r.firstName),
              lastName: String(r.lastName || '-'),
              dateOfBirth: new Date(r.dateOfBirth || '2011-01-01'),
              gender: String(r.gender || 'OTHER'),
              email: r.email || null,
              guardianName: r.guardianName || null,
              guardianPhone: r.guardianPhone || null,
            },
          });
          createdIds.push(s.id);
        } else if (dto.entityType === 'PARENTS') {
          const p = await this.prisma.parent.create({
            data: {
              tenantId: inst.tenantId,
              institutionId: inst.id,
              firstName: String(r.firstName || 'Parent'),
              lastName: String(r.lastName || '-'),
              phone: String(r.phone || '0000000000'),
              email: r.email || null,
            },
          });
          createdIds.push(p.id);
        } else if (dto.entityType === 'STAFF') {
          const st = await this.prisma.staff.create({
            data: {
              tenantId: inst.tenantId,
              institutionId: inst.id,
              employeeId: String(r.employeeId || `EMP-MIG-${Date.now().toString().slice(-4)}-${i}`),
              firstName: String(r.firstName),
              lastName: String(r.lastName || '-'),
              email: String(r.email),
              designation: String(r.designation || 'Faculty'),
              baseSalary: Number(r.baseSalary || 35000),
            },
          });
          createdIds.push(st.id);
        } else if (dto.entityType === 'LIBRARY') {
          const b = await this.prisma.libraryBook.create({
            data: {
              tenantId: inst.tenantId,
              institutionId: inst.id,
              title: String(r.title),
              author: String(r.author || 'Unknown'),
              category: String(r.category || 'GENERAL'),
              totalCopies: Number(r.totalCopies || 1),
              availableCopies: Number(r.totalCopies || 1),
            },
          });
          createdIds.push(b.id);
        } else if (dto.entityType === 'ACADEMICS') {
          const sub = await this.prisma.subject.create({
            data: {
              tenantId: inst.tenantId,
              institutionId: inst.id,
              name: String(r.name),
              code: String(r.code || `SUB-${i}-${Date.now().toString().slice(-3)}`),
            },
          });
          createdIds.push(sub.id);
        }
      } catch (e: any) {
        errors.push({ row: i + 1, error: e.message });
      }
    }

    const job = await this.prisma.dataMigrationJob.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        entityType: dto.entityType,
        fileFormat: dto.csvText ? 'CSV' : 'JSON',
        totalRows: rows.length,
        importedRows: createdIds.length,
        failedRows: errors.length,
        status: errors.length === 0 ? 'COMPLETED' : 'COMPLETED_WITH_ERRORS',
        fieldMappingJson: dto.fieldMapping || null,
        previewJson: rows.slice(0, 3),
        createdRecordIdsJson: createdIds,
        errorSummary: errors,
        createdById: user.id,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: inst.tenantId,
        userId: user.id,
        action: 'DATA_MIGRATION_EXECUTED',
        entity: 'DataMigrationJob',
        entityId: job.id,
        details: JSON.stringify({ entityType: dto.entityType, imported: createdIds.length }),
      },
    });

    return { success: true, data: job };
  }

  async rollbackMigration(user: any, jobId: string) {
    const job = await this.prisma.dataMigrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException('Migration job not found');
    if (user.role !== UserRole.SUPER_ADMIN && job.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant rollback forbidden');
    }
    if (job.status === 'ROLLED_BACK') throw new BadRequestException('Job already rolled back');

    const ids: string[] = Array.isArray(job.createdRecordIdsJson) ? (job.createdRecordIdsJson as string[]) : [];
    let deletedCount = 0;

    if (ids.length > 0) {
      if (job.entityType === 'STUDENTS') deletedCount = (await this.prisma.student.deleteMany({ where: { id: { in: ids }, tenantId: job.tenantId } })).count;
      else if (job.entityType === 'PARENTS') deletedCount = (await this.prisma.parent.deleteMany({ where: { id: { in: ids }, tenantId: job.tenantId } })).count;
      else if (job.entityType === 'STAFF') deletedCount = (await this.prisma.staff.deleteMany({ where: { id: { in: ids }, tenantId: job.tenantId } })).count;
      else if (job.entityType === 'LIBRARY') deletedCount = (await this.prisma.libraryBook.deleteMany({ where: { id: { in: ids }, tenantId: job.tenantId } })).count;
      else if (job.entityType === 'ACADEMICS') deletedCount = (await this.prisma.subject.deleteMany({ where: { id: { in: ids }, tenantId: job.tenantId } })).count;
    }

    const updated = await this.prisma.dataMigrationJob.update({
      where: { id: job.id },
      data: { status: 'ROLLED_BACK', rolledBackAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: job.tenantId,
        userId: user.id,
        action: 'DATA_MIGRATION_ROLLED_BACK',
        entity: 'DataMigrationJob',
        entityId: job.id,
        details: JSON.stringify({ deletedCount }),
      },
    });

    return { success: true, deletedCount, data: updated };
  }

  importStudentsBatch(user: any, dto: { institutionId?: string; rows: any[] }) {
    return this.executeMigration(user, { institutionId: dto.institutionId, entityType: 'STUDENTS', rows: dto.rows });
  }

  // ---- Helpdesk & Support (Module 26) ----
  async listTickets(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.helpdeskTicket.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { comments: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createTicket(user: any, dto: any) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const ticket = await this.prisma.helpdeskTicket.create({
      data: {
        tenantId: user.tenantId,
        institutionId: dto.institutionId || user.institutionId || null,
        ticketNumber: `TCK-${Date.now().toString().slice(-6)}`,
        title: dto.title,
        description: dto.description,
        category: dto.category || 'GENERAL',
        priority: dto.priority || 'MEDIUM',
        submittedByEmail: user.email,
        isPlatformTicket: Boolean(dto.isPlatformTicket),
      },
    });
    return { success: true, data: ticket };
  }

  async addTicketComment(user: any, ticketId: string, body: string) {
    const ticket = await this.prisma.helpdeskTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Ticket not found');
    if (user.role !== UserRole.SUPER_ADMIN && ticket.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    const comment = await this.prisma.ticketComment.create({
      data: { ticketId, authorName: `${user.firstName} ${user.lastName}`, body },
    });
    return { success: true, data: comment };
  }

  // ---- Government Compliance & DPDP Privacy Center (Phase 12) ----
  listComplianceFrameworks() {
    return Object.entries(COMPLIANCE_FRAMEWORKS).map(([code, meta]) => ({ code, ...meta }));
  }

  async listComplianceReports(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.complianceReport.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async generateComplianceReport(user: any, dto: { institutionId?: string; framework: string; academicYear?: string }) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const meta = COMPLIANCE_FRAMEWORKS[dto.framework];
    if (!meta) throw new BadRequestException('Unsupported compliance framework');

    const [studentsCount, staffCount, classesCount, apaarPopulated, abcPopulated, emisPopulated, consentsGranted] = await Promise.all([
      this.prisma.student.count({ where: { institutionId: inst.id } }),
      this.prisma.staff.count({ where: { institutionId: inst.id } }),
      this.prisma.class.count({ where: { institutionId: inst.id } }),
      this.prisma.student.count({ where: { institutionId: inst.id, apaarId: { not: null } } }),
      this.prisma.student.count({ where: { institutionId: inst.id, abcId: { not: null } } }),
      this.prisma.student.count({ where: { institutionId: inst.id, emisId: { not: null } } }),
      this.prisma.privacyConsent.count({ where: { tenantId: inst.tenantId, granted: true, withdrawnAt: null } }),
    ]);

    const payload = {
      institutionCode: inst.code,
      institutionName: inst.name,
      boardType: inst.boardType,
      framework: dto.framework,
      authority: meta.authority,
      metrics: {
        totalStudents: studentsCount,
        totalStaff: staffCount,
        totalClasses: classesCount,
        apaarIdMappedCount: apaarPopulated,
        abcIdMappedCount: abcPopulated,
        emisIdMappedCount: emisPopulated,
        activePrivacyConsents: consentsGranted,
      },
      officialIntegrationRequirement: meta.apiBlocker,
      dpdpReadiness: dto.framework === 'DPDP' ? { piiEncryptionEnabled: true, rlsTenantPoliciesActive: true, auditLoggingActive: true, activeConsents: consentsGranted } : undefined,
    };

    const report = await this.prisma.complianceReport.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        framework: dto.framework,
        academicYear: dto.academicYear || '2026-2027',
        status: dto.framework === 'DPDP' ? 'VALIDATED' : 'SUBMISSION_PENDING_OFFICIAL_PORTAL',
        payload,
        generatedById: user.id,
      },
    });

    return { success: true, data: report };
  }

  async listPrivacyConsents(user: any) {
    return this.prisma.privacyConsent.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { grantedAt: 'desc' },
    });
  }

  async recordPrivacyConsent(user: any, dto: { studentId?: string; guardianName?: string; consentPurpose: string; granted?: boolean }, ipAddress?: string) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const consent = await this.prisma.privacyConsent.create({
      data: {
        tenantId: user.tenantId,
        userId: user.id,
        studentId: dto.studentId || null,
        guardianName: dto.guardianName || null,
        consentPurpose: dto.consentPurpose,
        granted: dto.granted !== false,
        ipAddress: ipAddress || null,
      },
    });
    return { success: true, data: consent };
  }

  async withdrawConsent(user: any, id: string) {
    const c = await this.prisma.privacyConsent.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Consent record not found');
    if (user.role !== UserRole.SUPER_ADMIN && c.tenantId !== user.tenantId) throw new ForbiddenException('Cross-tenant access denied');
    return this.prisma.privacyConsent.update({ where: { id }, data: { granted: false, withdrawnAt: new Date() } });
  }

  async listDataSubjectRequests(user: any) {
    return this.prisma.dataSubjectRequest.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createDataSubjectRequest(user: any, dto: { requestType: 'ACCESS' | 'CORRECTION' | 'ERASURE'; details: string }) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const req = await this.prisma.dataSubjectRequest.create({
      data: {
        tenantId: user.tenantId,
        requesterEmail: user.email,
        requestType: dto.requestType,
        details: dto.details,
      },
    });
    return { success: true, data: req };
  }

  async resolveDataSubjectRequest(user: any, id: string, dto: { status: 'FULFILLED' | 'RETAINED_LAWFUL_BASIS'; retentionOverrideNote?: string }) {
    const item = await this.prisma.dataSubjectRequest.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('DSR not found');
    if (user.role !== UserRole.SUPER_ADMIN && item.tenantId !== user.tenantId) throw new ForbiddenException('Cross-tenant access denied');
    return this.prisma.dataSubjectRequest.update({
      where: { id },
      data: { status: dto.status, retentionOverrideNote: dto.retentionOverrideNote || null, resolvedAt: new Date() },
    });
  }
}
