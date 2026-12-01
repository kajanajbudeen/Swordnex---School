import { Controller, Get, Post, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { SuperAdminService } from './super-admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Private SwordNex Super Admin Control Center')
@Controller('super-admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
@ApiBearerAuth()
export class SuperAdminController {
  constructor(private readonly service: SuperAdminService) {}

  @Get('overview')
  getOverview() {
    return this.service.getPlatformOverview();
  }

  @Post('plans')
  upsertPlan(@Body() body: any) {
    return this.service.upsertPlan(body);
  }

  @Post('coupons')
  createCoupon(@Body() body: any) {
    return this.service.createCoupon(body);
  }

  @Post('subscriptions/invoice')
  createInvoice(@Body() body: any) {
    return this.service.createSubscriptionInvoice(body);
  }

  @Patch('invoices/:id/reconcile')
  reconcileInvoice(@Param('id') id: string) {
    return this.service.reconcileInvoice(id);
  }

  @Get('renewals')
  getRenewals() {
    return this.service.getUpcomingRenewals();
  }

  @Patch('institutions/:id/verify')
  verifyInstitution(@Param('id') id: string, @Body() body: { status: 'VERIFIED' | 'REJECTED' }) {
    return this.service.verifyInstitution(id, body.status);
  }

  @Patch('tenants/:id/suspend')
  suspendTenant(@Param('id') id: string, @Body() body: { suspend: boolean; reason?: string }) {
    return this.service.toggleTenantSuspension(id, body.suspend, body.reason);
  }

  @Patch('institutions/:id/modules')
  updateModules(@Param('id') id: string, @Body() body: any) {
    return this.service.updateInstitutionModulesAndBranding(id, body);
  }

  @Post('feature-flags')
  upsertFlag(@Body() body: any) {
    return this.service.upsertFeatureFlag(body);
  }

  @Post('subscriptions')
  assignSubscription(@Body() body: any) {
    return this.service.assignSubscription(body);
  }

  @Post('backups/trigger')
  triggerBackup(@CurrentUser() user: any, @Body() body?: { encrypt?: boolean }) {
    return this.service.triggerBackup(user.email, body?.encrypt !== false);
  }

  @Post('incidents')
  createIncident(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createIncident(user.email, body);
  }

  @Patch('incidents/:id')
  updateIncident(@Param('id') id: string, @Body() body: { status: string }) {
    return this.service.updateIncident(id, body.status);
  }

  @Get('security-logs')
  getSecurityLogs() {
    return this.service.getSecurityLogs();
  }
}
