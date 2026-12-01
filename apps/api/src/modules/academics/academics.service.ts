import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AttendanceStatus, UserRole } from '@prisma/client';

@Injectable()
export class AcademicsService {
  constructor(private prisma: PrismaService) {}

  private resolveInstitutionId(user: any, requestedInstId?: string): string {
    const id = requestedInstId || user.institutionId;
    if (!id) throw new BadRequestException('institutionId is required');
    return id;
  }

  private async verifyInstitutionOwnership(institutionId: string, user: any) {
    const inst = await this.prisma.institution.findUnique({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');
    if (user.role !== UserRole.SUPER_ADMIN && inst.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant institution access denied');
    }
    return inst;
  }

  // ---- Classes, Sections, Subjects & College Courses ----
  async listClasses(user: any, institutionId?: string) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.class.findMany({
      where: {
        ...(institutionId ? { institutionId } : {}),
        ...(!isSuperAdmin ? { institution: { tenantId: user.tenantId } } : {}),
      },
      include: { sections: true, _count: { select: { students: true } } },
      orderBy: { gradeLevel: 'asc' },
    });
  }

  async createClass(user: any, dto: { institutionId?: string; name: string; code: string; gradeLevel?: number; sectionName?: string }) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const cls = await this.prisma.class.create({
      data: {
        institutionId: inst.id,
        name: dto.name,
        code: dto.code,
        gradeLevel: dto.gradeLevel ?? null,
        sections: dto.sectionName ? { create: [{ name: dto.sectionName }] } : undefined,
      },
      include: { sections: true },
    });
    return { success: true, data: cls };
  }

  async listSubjects(user: any, institutionId?: string) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.subject.findMany({
      where: {
        ...(institutionId ? { institutionId } : {}),
        ...(!isSuperAdmin ? { tenantId: user.tenantId } : {}),
      },
      orderBy: { code: 'asc' },
    });
  }

  async createSubject(user: any, dto: any) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const subj = await this.prisma.subject.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        name: dto.name,
        code: dto.code.toUpperCase(),
        type: dto.type || 'CORE',
        credits: Number(dto.credits || 4),
        maxMarks: Number(dto.maxMarks || 100),
        passMarks: Number(dto.passMarks || 35),
      },
    });
    return { success: true, data: subj };
  }

  async listCourses(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.course.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { code: 'asc' },
    });
  }

  async createCourse(user: any, dto: any) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const course = await this.prisma.course.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        name: dto.name,
        code: dto.code.toUpperCase(),
        degreeType: dto.degreeType || 'UG',
        regulationCode: dto.regulationCode || 'R-2026',
        totalSemesters: Number(dto.totalSemesters || 8),
        totalCredits: Number(dto.totalCredits || 160),
        syllabusSummary: dto.syllabusSummary || null,
      },
    });
    return { success: true, data: course };
  }

  // ---- Timetable ----
  async listTimetable(user: any, classId?: string) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.timetableSlot.findMany({
      where: {
        ...(isSuperAdmin ? {} : { tenantId: user.tenantId }),
        ...(classId ? { classId } : {}),
      },
      include: { class: true, subject: true, teacher: true },
      orderBy: [{ dayOfWeek: 'asc' }, { periodNumber: 'asc' }],
    });
  }

  async createTimetableSlot(user: any, dto: any) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const slot = await this.prisma.timetableSlot.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        classId: dto.classId,
        sectionId: dto.sectionId || null,
        subjectId: dto.subjectId,
        teacherId: dto.teacherId || null,
        dayOfWeek: dto.dayOfWeek,
        periodNumber: Number(dto.periodNumber),
        startTime: dto.startTime,
        endTime: dto.endTime,
        roomNumber: dto.roomNumber || null,
      },
    });
    return { success: true, data: slot };
  }

  // ---- Attendance (Online + Offline Sync) ----
  async listAttendance(user: any, date?: string) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.attendanceRecord.findMany({
      where: {
        ...(isSuperAdmin ? {} : { tenantId: user.tenantId }),
        ...(date ? { date: new Date(date) } : {}),
      },
      include: {
        student: { select: { id: true, admissionNo: true, firstName: true, lastName: true } },
        class: { select: { id: true, name: true } },
      },
      orderBy: { date: 'desc' },
      take: 200,
    });
  }

  async markBulkAttendance(
    user: any,
    dto: { institutionId?: string; classId: string; date: string; method?: string; records: Array<{ studentId: string; status: AttendanceStatus; remarks?: string }> },
  ) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const parsedDate = new Date(dto.date);
    const results: any[] = [];

    for (const rec of dto.records) {
      const upserted = await this.prisma.attendanceRecord.upsert({
        where: { studentId_date: { studentId: rec.studentId, date: parsedDate } },
        update: {
          status: rec.status,
          method: dto.method || 'MANUAL',
          remarks: rec.remarks || null,
        },
        create: {
          tenantId: inst.tenantId,
          institutionId: inst.id,
          studentId: rec.studentId,
          classId: dto.classId,
          date: parsedDate,
          status: rec.status,
          method: dto.method || 'MANUAL',
          remarks: rec.remarks || null,
        },
      });
      results.push(upserted);
    }

    return { success: true, syncedCount: results.length, data: results };
  }

  // ---- Configurable Grading Scales & Examinations ----
  async listGradingScales(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.gradingScale.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createGradingScale(user: any, dto: { institutionId?: string; name: string; boardOrBody: string; isDefault?: boolean; rules: any[] }) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    if (!Array.isArray(dto.rules) || dto.rules.length === 0) {
      throw new BadRequestException('Grading scale must contain at least one rule band');
    }
    const scale = await this.prisma.gradingScale.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        name: dto.name,
        boardOrBody: dto.boardOrBody,
        isDefault: Boolean(dto.isDefault),
        rules: dto.rules,
      },
    });
    return { success: true, data: scale };
  }

  private evaluateGradeFromRules(percentage: number, rules: any[]) {
    const sorted = [...rules].sort((a, b) => Number(b.minPercentage) - Number(a.minPercentage));
    const found = sorted.find((r) => percentage >= Number(r.minPercentage) && percentage <= Number(r.maxPercentage));
    return found || sorted[sorted.length - 1] || { grade: 'N/A', gradePoint: 0 };
  }

  async listExams(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.examination.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: {
        examSubjects: { include: { subject: true } },
        examResults: { include: { student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } } } },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async createExam(user: any, dto: any) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const exam = await this.prisma.examination.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        name: dto.name,
        examType: dto.examType || 'TERM_1',
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        gradingScaleId: dto.gradingScaleId || null,
      },
    });
    return { success: true, data: exam };
  }

  async addExamSubject(user: any, examId: string, dto: { subjectId: string; examDate: string; maxMarks?: number; passMarks?: number }) {
    const exam = await this.prisma.examination.findUnique({ where: { id: examId } });
    if (!exam) throw new NotFoundException('Examination not found');
    if (user.role !== UserRole.SUPER_ADMIN && exam.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    const es = await this.prisma.examSubject.upsert({
      where: { examId_subjectId: { examId, subjectId: dto.subjectId } },
      update: { examDate: new Date(dto.examDate), maxMarks: Number(dto.maxMarks || 100), passMarks: Number(dto.passMarks || 35) },
      create: { examId, subjectId: dto.subjectId, examDate: new Date(dto.examDate), maxMarks: Number(dto.maxMarks || 100), passMarks: Number(dto.passMarks || 35) },
    });
    return { success: true, data: es };
  }

  async submitMarksAndPublish(
    user: any,
    examId: string,
    dto: { examSubjectId: string; entries: Array<{ studentId: string; marksObtained: number; isAbsent?: boolean }> },
  ) {
    const exam = await this.prisma.examination.findUnique({ where: { id: examId } });
    if (!exam) throw new NotFoundException('Examination not found');
    if (user.role !== UserRole.SUPER_ADMIN && exam.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }

    const examSubject = await this.prisma.examSubject.findUnique({ where: { id: dto.examSubjectId } });
    if (!examSubject) throw new NotFoundException('Exam subject not found');

    const scale = exam.gradingScaleId
      ? await this.prisma.gradingScale.findUnique({ where: { id: exam.gradingScaleId } })
      : await this.prisma.gradingScale.findFirst({ where: { institutionId: exam.institutionId, isDefault: true } });

    const rules: any[] = Array.isArray(scale?.rules)
      ? (scale.rules as any[])
      : [
          { grade: 'A+', minPercentage: 90, maxPercentage: 100, gradePoint: 10 },
          { grade: 'A', minPercentage: 75, maxPercentage: 89.99, gradePoint: 8.5 },
          { grade: 'B', minPercentage: 60, maxPercentage: 74.99, gradePoint: 7 },
          { grade: 'C', minPercentage: 40, maxPercentage: 59.99, gradePoint: 5 },
          { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gradePoint: 0 },
        ];

    for (const entry of dto.entries) {
      const pct = examSubject.maxMarks > 0 ? (entry.marksObtained / examSubject.maxMarks) * 100 : 0;
      const evaluated = this.evaluateGradeFromRules(pct, rules);
      await this.prisma.markEntry.upsert({
        where: { examSubjectId_studentId: { examSubjectId: examSubject.id, studentId: entry.studentId } },
        update: {
          marksObtained: entry.marksObtained,
          isAbsent: Boolean(entry.isAbsent),
          grade: evaluated.grade,
          gradePoint: Number(evaluated.gradePoint || 0),
        },
        create: {
          tenantId: exam.tenantId,
          examSubjectId: examSubject.id,
          studentId: entry.studentId,
          marksObtained: entry.marksObtained,
          isAbsent: Boolean(entry.isAbsent),
          grade: evaluated.grade,
          gradePoint: Number(evaluated.gradePoint || 0),
        },
      });

      const allMarks = await this.prisma.markEntry.findMany({
        where: { studentId: entry.studentId, examSubject: { examId } },
        include: { examSubject: true },
      });

      const total = allMarks.reduce((acc, m) => acc + m.marksObtained, 0);
      const maxTotal = allMarks.reduce((acc, m) => acc + m.examSubject.maxMarks, 0);
      const overallPct = maxTotal > 0 ? Number(((total / maxTotal) * 100).toFixed(2)) : 0;
      const overallEval = this.evaluateGradeFromRules(overallPct, rules);
      const isPassed = allMarks.every((m) => !m.isAbsent && m.marksObtained >= m.examSubject.passMarks);

      await this.prisma.examResult.upsert({
        where: { examId_studentId: { examId, studentId: entry.studentId } },
        update: {
          totalMarks: total,
          maxPossibleMarks: maxTotal,
          percentage: overallPct,
          gpa: Number(overallEval.gradePoint || 0),
          overallGrade: overallEval.grade,
          isPassed,
        },
        create: {
          tenantId: exam.tenantId,
          examId,
          studentId: entry.studentId,
          totalMarks: total,
          maxPossibleMarks: maxTotal,
          percentage: overallPct,
          gpa: Number(overallEval.gradePoint || 0),
          overallGrade: overallEval.grade,
          isPassed,
        },
      });
    }

    await this.prisma.examination.update({ where: { id: examId }, data: { status: 'PUBLISHED' } });
    return { success: true, message: 'Marks recorded and exam results computed with configured grading scale' };
  }

  // ---- Homework & Assignments ----
  async listAssignments(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.assignment.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { class: true, subject: true, _count: { select: { submissions: true } } },
      orderBy: { dueDate: 'asc' },
    });
  }

  async createAssignment(user: any, dto: any) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const item = await this.prisma.assignment.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        classId: dto.classId,
        subjectId: dto.subjectId,
        title: dto.title,
        description: dto.description,
        dueDate: new Date(dto.dueDate),
        maxMarks: Number(dto.maxMarks || 10),
      },
    });
    return { success: true, data: item };
  }

  async submitAssignment(user: any, assignmentId: string, dto: { studentId: string; notes?: string }) {
    const assignment = await this.prisma.assignment.findUnique({ where: { id: assignmentId } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (user.role !== UserRole.SUPER_ADMIN && assignment.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant submission forbidden');
    }
    const sub = await this.prisma.assignmentSubmission.upsert({
      where: { assignmentId_studentId: { assignmentId, studentId: dto.studentId } },
      update: { notes: dto.notes || null, status: 'SUBMITTED', submittedAt: new Date() },
      create: { assignmentId, studentId: dto.studentId, notes: dto.notes || null },
    });
    return { success: true, data: sub };
  }

  // ---- LMS ----
  async listLmsCourses(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.lmsCourse.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { lessons: { orderBy: { orderIndex: 'asc' } }, quizzes: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createLmsCourse(user: any, dto: any) {
    const inst = await this.verifyInstitutionOwnership(this.resolveInstitutionId(user, dto.institutionId), user);
    const course = await this.prisma.lmsCourse.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        title: dto.title,
        description: dto.description,
        instructorName: dto.instructorName || `${user.firstName} ${user.lastName}`,
        category: dto.category || 'GENERAL',
      },
    });
    return { success: true, data: course };
  }

  async addLmsLesson(user: any, courseId: string, dto: any) {
    const course = await this.prisma.lmsCourse.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('LMS Course not found');
    if (user.role !== UserRole.SUPER_ADMIN && course.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    const lesson = await this.prisma.lmsLesson.create({
      data: {
        courseId,
        title: dto.title,
        contentType: dto.contentType || 'TEXT',
        contentUrl: dto.contentUrl || null,
        textContent: dto.textContent || null,
        durationMinutes: Number(dto.durationMinutes || 15),
      },
    });
    return { success: true, data: lesson };
  }
}
