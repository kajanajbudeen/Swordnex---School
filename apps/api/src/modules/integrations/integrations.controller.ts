import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { IntegrationsService } from './integrations.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('SwordNex Product Ecosystem Adapters')
@Controller('integrations')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class IntegrationsController {
  constructor(private readonly service: IntegrationsService) {}

  @Get('ecosystem')
  list(@CurrentUser() user: any) {
    return this.service.listIntegrations(user);
  }

  @Post('ecosystem/configure')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  configure(@CurrentUser() user: any, @Body() body: any) {
    return this.service.configureIntegration(user, body);
  }

  @Post('ecosystem/:product/verify')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  verify(@CurrentUser() user: any, @Param('product') product: string) {
    return this.service.testSync(user, product);
  }
}
