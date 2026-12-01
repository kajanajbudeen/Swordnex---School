import { Controller, Get, Post, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { AdvancedAcademicsService } from './advanced-academics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Advanced Academics, Workflows & Calendar')
@Controller('academics')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class AdvancedAcademicsController {
  constructor(private readonly adv: AdvancedAcademicsService) {}

  @Post('timetable/auto-generate')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.HOD)
  autoGenerateTimetable(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.autoGenerateTimetable(user, body);
  }

  @Post('rollover')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL)
  rollover(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.rolloverAcademicYear(user, body);
  }

  @Post('promote-students')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.CLASS_TEACHER)
  promoteStudents(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.promoteStudents(user, body);
  }

  @Get('question-bank')
  listQuestionBank(@CurrentUser() user: any) {
    return this.adv.listQuestionBank(user);
  }

  @Post('question-bank')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TEACHER, UserRole.FACULTY, UserRole.HOD)
  createQuestion(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.createQuestion(user, body);
  }

  @Get('exams/:id/hall-ticket/:studentId')
  getHallTicket(@CurrentUser() user: any, @Param('id') id: string, @Param('studentId') studentId: string) {
    return this.adv.getHallTicket(user, id, studentId);
  }

  @Get('exams/:id/report-card/:studentId')
  getReportCard(@CurrentUser() user: any, @Param('id') id: string, @Param('studentId') studentId: string) {
    return this.adv.getReportCard(user, id, studentId);
  }

  @Get('ptm')
  listPtm(@CurrentUser() user: any) {
    return this.adv.listPtm(user);
  }

  @Post('ptm')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TEACHER, UserRole.CLASS_TEACHER, UserRole.PRINCIPAL)
  createPtm(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.createPtm(user, body);
  }

  @Get('scholarships')
  listScholarships(@CurrentUser() user: any) {
    return this.adv.listScholarships(user);
  }

  @Post('scholarships')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.ACCOUNTANT)
  createScholarship(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.createScholarship(user, body);
  }

  @Get('approvals')
  listApprovals(@CurrentUser() user: any) {
    return this.adv.listApprovals(user);
  }

  @Post('approvals')
  createApproval(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.createApproval(user, body);
  }

  @Patch('approvals/:id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.VICE_PRINCIPAL, UserRole.HOD, UserRole.ACCOUNTANT)
  decideApproval(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.adv.decideApproval(user, id, body);
  }

  @Get('calendar')
  listCalendar(@CurrentUser() user: any) {
    return this.adv.listCalendarEvents(user);
  }

  @Post('calendar')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.VICE_PRINCIPAL)
  createCalendarEvent(@CurrentUser() user: any, @Body() body: any) {
    return this.adv.createCalendarEvent(user, body);
  }
}
