import { Controller, Get, Post, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { InstitutionsService } from './institutions.service';
import { CreateInstitutionDto, RegisterOnboardingDto } from './dto/create-institution.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Institutions')
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly institutionsService: InstitutionsService) {}

  @Post('onboarding/register')
  @ApiOperation({ summary: 'Public fresh institution onboarding registration (with email verification)' })
  @ApiResponse({ status: 201, description: 'Institution & trial tenant registered' })
  async registerOnboarding(@Body() dto: RegisterOnboardingDto) {
    return this.institutionsService.registerOnboarding(dto);
  }

  @Get('dashboard/kpis')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get real database-computed institution executive KPI metrics' })
  async getKpis(@CurrentUser() user: any) {
    return this.institutionsService.getDashboardKpis(user);
  }

  @Get()
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List tenant-scoped institutions' })
  async findAll(@CurrentUser() user: any) {
    return this.institutionsService.findAll(user);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get detailed institution profile (tenant-isolated)' })
  async findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.institutionsService.findOne(id, user);
  }

  @Post()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_OWNER, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create an additional institution under caller tenant' })
  async create(@Body() dto: CreateInstitutionDto, @CurrentUser() user: any) {
    return this.institutionsService.create(dto, user);
  }

  @Patch(':id/setup')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_OWNER, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.PRINCIPAL)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Configure institution branding, modules, and onboarding state' })
  async updateSetup(@Param('id') id: string, @CurrentUser() user: any, @Body() body: any) {
    return this.institutionsService.updateSetup(id, user, body);
  }
}
