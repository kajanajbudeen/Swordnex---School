import { Controller, Get, Post, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('AI Education Studio')
@Controller('ai')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('status')
  getStatus(@CurrentUser() user: any) {
    return this.aiService.getStatus(user);
  }

  @Post('credits/topup')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT)
  topUp(@CurrentUser() user: any, @Body() body: any) {
    return this.aiService.topUpCredits(user, body);
  }

  @Post('generate')
  generate(@CurrentUser() user: any, @Body() body: any) {
    return this.aiService.generate(user, body);
  }

  @Get('knowledge-base')
  listKb(@CurrentUser() user: any) {
    return this.aiService.listKnowledgeBase(user);
  }

  @Post('knowledge-base')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER, UserRole.HOD)
  addKb(@CurrentUser() user: any, @Body() body: any) {
    return this.aiService.addKnowledgeDoc(user, body);
  }

  @Get('reviews')
  listReviews(@CurrentUser() user: any) {
    return this.aiService.listReviews(user);
  }

  @Patch('reviews/:id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.HOD, UserRole.TEACHER)
  decideReview(@CurrentUser() user: any, @Param('id') id: string, @Body() body: { status: 'APPROVED' | 'REJECTED' }) {
    return this.aiService.decideReview(user, id, body.status);
  }
}
