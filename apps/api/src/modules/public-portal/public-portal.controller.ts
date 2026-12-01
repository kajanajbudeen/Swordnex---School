import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PublicPortalService } from './public-portal.service';

@ApiTags('Public Institution Portal')
@Controller('public-portal')
export class PublicPortalController {
  constructor(private readonly service: PublicPortalService) {}

  @Get('directory')
  @ApiOperation({ summary: 'List active public institution portals' })
  listDirectory() {
    return this.service.listPublicInstitutions();
  }

  @Get('verify-certificate/:hash')
  @ApiOperation({ summary: 'Verify issued digital certificate hash publicly' })
  verifyCertificate(@Param('hash') hash: string) {
    return this.service.verifyCertificate(hash);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Load public portal data for an institution by slug or code' })
  getPortal(@Param('slug') slug: string) {
    return this.service.getPortalBySlug(slug);
  }

  @Post(':slug/inquiry')
  @ApiOperation({ summary: 'Submit public admission inquiry directly to institution CRM' })
  submitInquiry(@Param('slug') slug: string, @Body() body: any) {
    return this.service.submitPublicInquiry(slug, body);
  }
}
