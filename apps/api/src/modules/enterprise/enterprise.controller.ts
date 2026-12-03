import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { EnterpriseService } from './enterprise.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Analytics, Certificates, Documents, Migration, Helpdesk, Compliance & DPDP Privacy')
@Controller('enterprise')
export class EnterpriseController {
  constructor(private readonly service: EnterpriseService) {}

  @Get('documents/:id/download')
  downloadSigned(@Param('id') id: string, @Query('exp') exp: string, @Query('sig') sig: string) {
    return this.service.downloadSignedDocument(id, exp, sig);
  }

  @Get('analytics')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  getAnalytics(@CurrentUser() user: any) {
    return this.service.getAnalytics(user);
  }

  @Get('certificates')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listCertificates(@CurrentUser() user: any) {
    return this.service.listCertificates(user);
  }

  @Post('certificates')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.EXAM_CONTROLLER)
  @ApiBearerAuth()
  issueCertificate(@CurrentUser() user: any, @Body() body: any) {
    return this.service.issueCertificate(user, body);
  }

  @Get('certificates/:id/pdf')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  downloadCertificatePdf(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.generateCertificatePdf(user, id);
  }

  @Get('documents')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listDocuments(@CurrentUser() user: any) {
    return this.service.listDocuments(user);
  }

  @Post('documents/upload')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  uploadDocument(@CurrentUser() user: any, @Body() body: any) {
    return this.service.uploadDocument(user, body);
  }

  @Get('documents/:id/signed-url')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  getSignedUrl(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.getSignedDocumentUrl(user, id);
  }

  @Get('migration/jobs')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listMigrationJobs(@CurrentUser() user: any) {
    return this.service.listMigrationJobs(user);
  }

  @Post('migration/preview')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  @ApiBearerAuth()
  previewMigration(@CurrentUser() user: any, @Body() body: any) {
    return this.service.previewMigration(user, body);
  }

  @Post('migration/execute')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  @ApiBearerAuth()
  executeMigration(@CurrentUser() user: any, @Body() body: any) {
    return this.service.executeMigration(user, body);
  }

  @Post('migration/:id/rollback')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  @ApiBearerAuth()
  rollbackMigration(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.rollbackMigration(user, id);
  }

  @Post('migration/import-students')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  @ApiBearerAuth()
  importStudents(@CurrentUser() user: any, @Body() body: any) {
    return this.service.importStudentsBatch(user, body);
  }

  @Get('helpdesk')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listTickets(@CurrentUser() user: any) {
    return this.service.listTickets(user);
  }

  @Post('helpdesk')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  createTicket(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createTicket(user, body);
  }

  @Post('helpdesk/:id/comments')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  addComment(@CurrentUser() user: any, @Param('id') id: string, @Body() body: { body: string }) {
    return this.service.addTicketComment(user, id, body.body);
  }

  @Get('compliance/frameworks')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listFrameworks() {
    return this.service.listComplianceFrameworks();
  }

  @Get('compliance/reports')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listComplianceReports(@CurrentUser() user: any) {
    return this.service.listComplianceReports(user);
  }

  @Post('compliance/generate')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.EXAM_CONTROLLER)
  @ApiBearerAuth()
  generateComplianceReport(@CurrentUser() user: any, @Body() body: any) {
    return this.service.generateComplianceReport(user, body);
  }

  @Get('privacy/consents')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listConsents(@CurrentUser() user: any) {
    return this.service.listPrivacyConsents(user);
  }

  @Post('privacy/consents')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  recordConsent(@CurrentUser() user: any, @Body() body: any, @Req() req: any) {
    return this.service.recordPrivacyConsent(user, body, req.ip);
  }

  @Patch('privacy/consents/:id/withdraw')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  withdrawConsent(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.withdrawConsent(user, id);
  }

  @Get('privacy/requests')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listDsr(@CurrentUser() user: any) {
    return this.service.listDataSubjectRequests(user);
  }

  @Post('privacy/requests')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  createDsr(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createDataSubjectRequest(user, body);
  }

  @Patch('privacy/requests/:id/resolve')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL)
  @ApiBearerAuth()
  resolveDsr(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.service.resolveDataSubjectRequest(user, id, body);
  }
}
