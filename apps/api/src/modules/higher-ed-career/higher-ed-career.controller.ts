import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { HigherEdCareerService } from './higher-ed-career.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Research, Accreditation, Placements & Alumni')
@Controller('career')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class HigherEdCareerController {
  constructor(private readonly service: HigherEdCareerService) {}

  @Get('research')
  listResearch(@CurrentUser() user: any) {
    return this.service.listResearchAndAccreditation(user);
  }

  @Post('research/publications')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.DEAN, UserRole.HOD, UserRole.FACULTY)
  createPub(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createPublication(user, body);
  }

  @Post('accreditation')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.DEAN, UserRole.HOD)
  createAccreditation(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createAccreditationMetric(user, body);
  }

  @Get('placements')
  listPlacements(@CurrentUser() user: any) {
    return this.service.listPlacements(user);
  }

  @Post('placements')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PLACEMENT_OFFICER)
  createPlacement(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createPlacement(user, body);
  }

  @Post('placements/:id/apply')
  applyToPlacement(@CurrentUser() user: any, @Param('id') id: string, @Body() body: { studentId: string }) {
    return this.service.applyToPlacement(user, id, body.studentId);
  }

  @Get('alumni')
  listAlumni(@CurrentUser() user: any) {
    return this.service.listAlumni(user);
  }

  @Post('alumni')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ALUMNI, UserRole.PLACEMENT_OFFICER)
  createAlumni(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createAlumniProfile(user, body);
  }
}
