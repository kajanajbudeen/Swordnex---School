import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';

@Injectable()
export class AdvancedAcademicsService {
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

  /**
   * Automatic timetable slot generator with teacher + class + room conflict detection.
   */
  async autoGenerateTimetable(
    user: any,
    dto: {
      institutionId?: string;
      classId: string;
      days?: string[];
      periodsPerDay?: number;
      allocations: Array<{ subjectId: string; teacherId?: string; roomNumber?: string; periodsNeeded?: number }>;
    },
  ) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const days = dto.days?.length ? dto.days : ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
    const periodsPerDay = Math.min(10, Math.max(1, Number(dto.periodsPerDay || 6)));

    const existingAll = await this.prisma.timetableSlot.findMany({ where: { institutionId: inst.id } });
    const occupiedTeacher = new Set(existingAll.filter((s) => s.teacherId).map((s) => `${s.dayOfWeek}:${s.periodNumber}:${s.teacherId}`));
    const occupiedClass = new Set(existingAll.map((s) => `${s.dayOfWeek}:${s.periodNumber}:${s.classId}`));
    const occupiedRoom = new Set(existingAll.filter((s) => s.roomNumber).map((s) => `${s.dayOfWeek}:${s.periodNumber}:${s.roomNumber}`));

    const created: any[] = [];
    const conflicts: string[] = [];

    for (const alloc of dto.allocations || []) {
      let remaining = Number(alloc.periodsNeeded || 1);
      for (const day of days) {
        if (remaining <= 0) break;
        for (let p = 1; p <= periodsPerDay; p++) {
          if (remaining <= 0) break;
          const classKey = `${day}:${p}:${dto.classId}`;
          const teacherKey = alloc.teacherId ? `${day}:${p}:${alloc.teacherId}` : null;
          const roomKey = alloc.roomNumber ? `${day}:${p}:${alloc.roomNumber}` : null;

          if (occupiedClass.has(classKey)) continue;
          if (teacherKey && occupiedTeacher.has(teacherKey)) {
            conflicts.push(`Teacher conflict skipped on ${day} P${p}`);
            continue;
          }
          if (roomKey && occupiedRoom.has(roomKey)) {
            conflicts.push(`Room ${alloc.roomNumber} conflict skipped on ${day} P${p}`);
            continue;
          }

          const startHour = 8 + p;
          const slot = await this.prisma.timetableSlot.create({
            data: {
              tenantId: inst.tenantId,
              institutionId: inst.id,
              classId: dto.classId,
              subjectId: alloc.subjectId,
              teacherId: alloc.teacherId || null,
              dayOfWeek: day,
              periodNumber: p,
              startTime: `${String(startHour).padStart(2, '0')}:00`,
              endTime: `${String(startHour).padStart(2, '0')}:45`,
              roomNumber: alloc.roomNumber || null,
            },
          });
          created.push(slot);
          occupiedClass.add(classKey);
          if (teacherKey) occupiedTeacher.add(teacherKey);
          if (roomKey) occupiedRoom.add(roomKey);
          remaining--;
        }
      }
      if (remaining > 0) conflicts.push(`Unplaced ${remaining} period(s) for subject ${alloc.subjectId}`);
    }

    return { success: true, createdCount: created.length, conflicts, data: created };
  }

  async rolloverAcademicYear(user: any, dto: { institutionId?: string; newYearName: string; startDate: string; endDate: string }) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    await this.prisma.academicYear.updateMany({ where: { institutionId: inst.id }, data: { isCurrent: false } });
    const nextYear = await this.prisma.academicYear.create({
      data: {
        institutionId: inst.id,
        name: dto.newYearName,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        isCurrent: true,
      },
    });
    return { success: true, data: nextYear };
  }

  async promoteStudents(user: any, dto: { studentIds: string[]; targetClassId: string; status?: string }) {
    const cls = await this.prisma.class.findUnique({ where: { id: dto.targetClassId }, include: { institution: true } });
    if (!cls) throw new NotFoundException('Target class not found');
    if (user.role !== UserRole.SUPER_ADMIN && cls.institution.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant promotion denied');
    }
    const res = await this.prisma.student.updateMany({
      where: {
        id: { in: dto.studentIds || [] },
        tenantId: cls.institution.tenantId,
      },
      data: {
        classId: cls.id,
        status: dto.status || 'ACTIVE',
      },
    });
    return { success: true, promotedCount: res.count };
  }

  async listQuestionBank(user: any) {
    return this.prisma.questionBankItem.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createQuestion(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const q = await this.prisma.questionBankItem.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        subjectId: dto.subjectId || null,
        classId: dto.classId || null,
        questionText: dto.questionText,
        questionType: dto.questionType || 'MCQ',
        bloomLevel: dto.bloomLevel || 'UNDERSTAND',
        difficulty: dto.difficulty || 'MEDIUM',
        marks: Number(dto.marks || 1),
        optionsJson: dto.optionsJson || null,
        correctAnswer: dto.correctAnswer || null,
      },
    });
    return { success: true, data: q };
  }

  async getHallTicket(user: any, examId: string, studentId: string) {
    const [exam, student] = await Promise.all([
      this.prisma.examination.findUnique({ where: { id: examId }, include: { examSubjects: { include: { subject: true } }, institution: true } }),
      this.prisma.student.findUnique({ where: { id: studentId }, include: { class: true, section: true } }),
    ]);
    if (!exam || !student) throw new NotFoundException('Examination or student not found');
    if (user.role !== UserRole.SUPER_ADMIN && (exam.tenantId !== user.tenantId || student.tenantId !== user.tenantId)) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    return {
      hallTicketNo: `HT-${exam.id.slice(0, 4).toUpperCase()}-${student.admissionNo}`,
      institution: { name: exam.institution.name, code: exam.institution.code },
      examination: { name: exam.name, examType: exam.examType, startDate: exam.startDate, endDate: exam.endDate },
      student: { admissionNo: student.admissionNo, name: `${student.firstName} ${student.lastName}`, className: student.class?.name, rollNo: student.rollNo },
      schedule: exam.examSubjects.map((es) => ({ subject: es.subject.name, code: es.subject.code, examDate: es.examDate, maxMarks: es.maxMarks })),
    };
  }

  async getReportCard(user: any, examId: string, studentId: string) {
    const [result, marks, student] = await Promise.all([
      this.prisma.examResult.findUnique({ where: { examId_studentId: { examId, studentId } }, include: { examination: { include: { institution: true } } } }),
      this.prisma.markEntry.findMany({ where: { studentId, examSubject: { examId } }, include: { examSubject: { include: { subject: true } } } }),
      this.prisma.student.findUnique({ where: { id: studentId }, include: { class: true } }),
    ]);
    if (!result || !student) throw new NotFoundException('Report card not published yet');
    if (user.role !== UserRole.SUPER_ADMIN && student.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    return {
      institution: result.examination.institution.name,
      boardType: result.examination.institution.boardType,
      examination: result.examination.name,
      student: { admissionNo: student.admissionNo, name: `${student.firstName} ${student.lastName}`, className: student.class?.name },
      subjects: marks.map((m) => ({ subject: m.examSubject.subject.name, obtained: m.marksObtained, max: m.examSubject.maxMarks, grade: m.grade, gradePoint: m.gradePoint })),
      summary: { totalMarks: result.totalMarks, maxPossibleMarks: result.maxPossibleMarks, percentage: result.percentage, gpa: result.gpa, overallGrade: result.overallGrade, isPassed: result.isPassed },
    };
  }

  async listPtm(user: any) {
    return this.prisma.ptmSchedule.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  async createPtm(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const ptm = await this.prisma.ptmSchedule.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        teacherId: dto.teacherId || null,
        studentId: dto.studentId,
        parentName: dto.parentName,
        scheduledAt: new Date(dto.scheduledAt),
        mode: dto.mode || 'IN_PERSON',
        notes: dto.notes || null,
      },
    });
    return { success: true, data: ptm };
  }

  async listScholarships(user: any) {
    return this.prisma.scholarship.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createScholarship(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const s = await this.prisma.scholarship.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        name: dto.name,
        criteria: dto.criteria,
        discountType: dto.discountType || 'PERCENT',
        discountValue: Number(dto.discountValue),
        maxRecipients: Number(dto.maxRecipients || 25),
      },
    });
    return { success: true, data: s };
  }

  async listApprovals(user: any) {
    return this.prisma.approvalRequest.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createApproval(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const req = await this.prisma.approvalRequest.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
        title: dto.title,
        requestedById: user.id,
      },
    });
    return { success: true, data: req };
  }

  async decideApproval(user: any, id: string, dto: { status: 'APPROVED' | 'REJECTED'; notes?: string }) {
    const item = await this.prisma.approvalRequest.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Approval request not found');
    if (user.role !== UserRole.SUPER_ADMIN && item.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant decision denied');
    }
    const updated = await this.prisma.approvalRequest.update({
      where: { id },
      data: { status: dto.status, approverId: user.id, decisionNotes: dto.notes || null, decidedAt: new Date() },
    });
    return { success: true, data: updated };
  }

  async listCalendarEvents(user: any) {
    return this.prisma.calendarEvent.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { startDate: 'asc' },
    });
  }

  async createCalendarEvent(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const ev = await this.prisma.calendarEvent.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        title: dto.title,
        eventType: dto.eventType || 'ACADEMIC',
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        description: dto.description || null,
      },
    });
    return { success: true, data: ev };
  }
}
