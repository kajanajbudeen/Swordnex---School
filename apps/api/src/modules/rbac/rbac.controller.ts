import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RbacService } from './rbac.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('RBAC')
@Controller('rbac')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get('my-portal-config')
  @ApiOperation({ summary: 'Get role-specific portal configuration and data scope (unrestricted role switching disabled)' })
  async getMyPortalConfig(@CurrentUser() user: any) {
    return this.rbacService.getMyPortalConfig(user);
  }

  @Get('roles')
  @ApiOperation({ summary: 'List predefined system roles and tenant custom roles (unrestricted role switching disabled)' })
  async listRoles(@CurrentUser() user: any) {
    return this.rbacService.listRoles(user);
  }

  @Get('permissions')
  @ApiOperation({ summary: 'List master granular permissions' })
  async listPermissions() {
    return this.rbacService.listPermissions();
  }

  @Post('roles')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Create a tenant-scoped custom role' })
  async createCustomRole(@CurrentUser() user: any, @Body() body: any) {
    return this.rbacService.createCustomRole(user, body);
  }

  @Get('audit-logs')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL)
  @ApiOperation({ summary: 'Inspect security & operational audit logs' })
  async listAuditLogs(@CurrentUser() user: any) {
    return this.rbacService.listAuditLogs(user);
  }
}
