import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AcademicsService } from './academics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Academics, Attendance, Exams & LMS')
@Controller('academics')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class AcademicsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get('classes')
  @ApiOperation({ summary: 'List classes and sections' })
  listClasses(@CurrentUser() user: any, @Query('institutionId') institutionId?: string) {
    return this.academicsService.listClasses(user, institutionId);
  }

  @Post('classes')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL)
  createClass(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createClass(user, body);
  }

  @Get('subjects')
  listSubjects(@CurrentUser() user: any, @Query('institutionId') institutionId?: string) {
    return this.academicsService.listSubjects(user, institutionId);
  }

  @Post('subjects')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.HOD)
  createSubject(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createSubject(user, body);
  }

  @Get('courses')
  @ApiOperation({ summary: 'List College/University degree programs and CBCS credits' })
  listCourses(@CurrentUser() user: any) {
    return this.academicsService.listCourses(user);
  }

  @Post('courses')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.DEAN, UserRole.HOD, UserRole.PRINCIPAL)
  createCourse(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createCourse(user, body);
  }

  @Get('timetable')
  listTimetable(@CurrentUser() user: any, @Query('classId') classId?: string) {
    return this.academicsService.listTimetable(user, classId);
  }

  @Post('timetable')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.HOD)
  createTimetableSlot(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createTimetableSlot(user, body);
  }

  @Get('attendance')
  listAttendance(@CurrentUser() user: any, @Query('date') date?: string) {
    return this.academicsService.listAttendance(user, date);
  }

  @Post('attendance/bulk')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER, UserRole.CLASS_TEACHER, UserRole.FACULTY)
  @ApiOperation({ summary: 'Mark daily/offline-synced student attendance' })
  markBulkAttendance(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.markBulkAttendance(user, body);
  }

  @Get('grading-scales')
  listGradingScales(@CurrentUser() user: any) {
    return this.academicsService.listGradingScales(user);
  }

  @Post('grading-scales')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.EXAM_CONTROLLER)
  createGradingScale(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createGradingScale(user, body);
  }

  @Get('exams')
  listExams(@CurrentUser() user: any) {
    return this.academicsService.listExams(user);
  }

  @Post('exams')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.EXAM_CONTROLLER)
  createExam(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createExam(user, body);
  }

  @Post('exams/:id/subjects')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.EXAM_CONTROLLER)
  addExamSubject(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.academicsService.addExamSubject(user, id, body);
  }

  @Post('exams/:id/marks')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.EXAM_CONTROLLER, UserRole.TEACHER, UserRole.FACULTY)
  submitMarks(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.academicsService.submitMarksAndPublish(user, id, body);
  }

  @Get('assignments')
  listAssignments(@CurrentUser() user: any) {
    return this.academicsService.listAssignments(user);
  }

  @Post('assignments')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.TEACHER, UserRole.FACULTY)
  createAssignment(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createAssignment(user, body);
  }

  @Post('assignments/:id/submit')
  submitAssignment(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.academicsService.submitAssignment(user, id, body);
  }

  @Get('lms/courses')
  listLmsCourses(@CurrentUser() user: any) {
    return this.academicsService.listLmsCourses(user);
  }

  @Post('lms/courses')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.TEACHER, UserRole.FACULTY, UserRole.HOD)
  createLmsCourse(@CurrentUser() user: any, @Body() body: any) {
    return this.academicsService.createLmsCourse(user, body);
  }

  @Post('lms/courses/:id/lessons')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.TEACHER, UserRole.FACULTY)
  addLmsLesson(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.academicsService.addLmsLesson(user, id, body);
  }
}
