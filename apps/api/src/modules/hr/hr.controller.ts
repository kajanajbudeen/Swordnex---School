import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { HrService } from './hr.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('HR & Configurable Payroll')
@Controller('hr')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class HrController {
  constructor(private readonly hrService: HrService) {}

  @Get('staff')
  listStaff(@CurrentUser() user: any) {
    return this.hrService.listStaff(user);
  }

  @Post('staff')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.HR_MANAGER, UserRole.PRINCIPAL)
  createStaff(@CurrentUser() user: any, @Body() body: any) {
    return this.hrService.createStaff(user, body);
  }

  @Get('payroll-rules')
  listPayrollRules(@CurrentUser() user: any) {
    return this.hrService.listPayrollRules(user);
  }

  @Post('payroll-rules')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.HR_MANAGER, UserRole.ACCOUNTANT)
  createPayrollRule(@CurrentUser() user: any, @Body() body: any) {
    return this.hrService.createPayrollRule(user, body);
  }

  @Get('leaves')
  listLeaves(@CurrentUser() user: any) {
    return this.hrService.listLeaves(user);
  }

  @Post('leaves')
  createLeave(@CurrentUser() user: any, @Body() body: any) {
    return this.hrService.createLeave(user, body);
  }

  @Get('payroll/runs')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.HR_MANAGER, UserRole.ACCOUNTANT)
  listPayrollRuns(@CurrentUser() user: any) {
    return this.hrService.listPayrollRuns(user);
  }

  @Post('payroll/run')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.HR_MANAGER, UserRole.ACCOUNTANT)
  runPayroll(@CurrentUser() user: any, @Body() body: any) {
    return this.hrService.runPayroll(user, body);
  }
}
