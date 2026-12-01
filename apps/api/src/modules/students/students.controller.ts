import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { StudentsService } from './students.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Students & Admissions')
@Controller('students')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @ApiOperation({ summary: 'Search and paginate enrolled students (tenant-isolated)' })
  async findAll(
    @CurrentUser() user: any,
    @Query('institutionId') institutionId?: string,
    @Query('search') search?: string,
    @Query('classId') classId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.studentsService.findAll(user, { institutionId, search, classId, page, limit });
  }

  @Get('admissions/pipeline')
  @ApiOperation({ summary: 'List admissions CRM pipeline applications' })
  async listAdmissions(@CurrentUser() user: any) {
    return this.studentsService.listAdmissions(user);
  }

  @Post('admissions')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.INSTITUTION_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.PRINCIPAL,
    UserRole.ADMISSION_OFFICER,
    UserRole.RECEPTIONIST,
  )
  @ApiOperation({ summary: 'Create admission CRM inquiry or application' })
  async createAdmission(@CurrentUser() user: any, @Body() body: any) {
    return this.studentsService.createAdmission(user, body);
  }

  @Patch('admissions/:id/stage')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.ADMISSION_OFFICER)
  @ApiOperation({ summary: 'Advance admission stage and optionally enroll student' })
  async advanceAdmission(@Param('id') id: string, @CurrentUser() user: any, @Body() body: { stage: string; classId?: string }) {
    return this.studentsService.advanceAdmissionStage(id, user, body.stage, body.classId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get detailed student 360-degree profile' })
  async findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.studentsService.findOne(id, user);
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL, UserRole.ADMISSION_OFFICER)
  @ApiOperation({ summary: 'Enroll a new student' })
  async create(@CurrentUser() user: any, @Body() body: any) {
    return this.studentsService.create(user, body);
  }

  @Patch(':id/status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL)
  @ApiOperation({ summary: 'Update student enrollment status (ACTIVE, ALUMNI, TRANSFERRED)' })
  async updateStatus(@Param('id') id: string, @CurrentUser() user: any, @Body() body: { status: string }) {
    return this.studentsService.updateStatus(id, user, body.status);
  }

  @Post(':id/qr-card')
  @ApiOperation({ summary: 'Generate QR-based Student ID Card payload' })
  async qrCard(@Param('id') id: string, @CurrentUser() user: any) {
    return this.studentsService.generateQrIdCard(id, user);
  }

  @Post('link-siblings')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.ADMISSION_OFFICER)
  @ApiOperation({ summary: 'Link sibling student accounts for family concessions & parent portal' })
  async linkSiblings(@CurrentUser() user: any, @Body() body: { studentIds: string[] }) {
    return this.studentsService.linkSiblings(user, body.studentIds);
  }
}
