import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { CampusOpsService } from './campus-ops.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Campus Operations (Communication, Fleet, Library, Hostel, Inventory, Safety)')
@Controller('ops')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class CampusOpsController {
  constructor(private readonly ops: CampusOpsService) {}

  @Get('announcements')
  listAnnouncements(@CurrentUser() user: any) {
    return this.ops.listAnnouncements(user);
  }

  @Post('announcements')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER)
  createAnnouncement(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createAnnouncement(user, body);
  }

  @Get('messages')
  listMessages(@CurrentUser() user: any) {
    return this.ops.listMessages(user);
  }

  @Post('messages')
  sendMessage(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.sendMessage(user, body);
  }

  @Get('notifications/preferences')
  getPreferences(@CurrentUser() user: any) {
    return this.ops.getNotificationPreferences(user);
  }

  @Put('notifications/preferences')
  updatePreferences(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.updateNotificationPreferences(user, body);
  }

  @Post('notifications/dispatch')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER, UserRole.TRANSPORT_MANAGER)
  dispatchNotification(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.dispatchNotification(user, body);
  }

  @Get('notifications/deliveries')
  listDeliveries(@CurrentUser() user: any) {
    return this.ops.listDeliveries(user);
  }

  @Post('notifications/:id/retry')
  retryDelivery(@CurrentUser() user: any, @Param('id') id: string) {
    return this.ops.retryDelivery(user, id);
  }

  @Get('transport/vehicles')
  listVehicles(@CurrentUser() user: any) {
    return this.ops.listVehicles(user);
  }

  @Post('transport/vehicles')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TRANSPORT_MANAGER)
  createVehicle(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createVehicle(user, body);
  }

  @Post('transport/routes')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TRANSPORT_MANAGER)
  createRoute(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createRoute(user, body);
  }

  @Post('transport/gps')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TRANSPORT_MANAGER, UserRole.STAFF)
  logGps(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.logGps(user, body);
  }

  @Get('transport/parent-track')
  parentTrack(@CurrentUser() user: any) {
    return this.ops.getParentTransportView(user);
  }

  @Get('transport/alerts')
  maintenanceAlerts(@CurrentUser() user: any) {
    return this.ops.getMaintenanceAlerts(user);
  }

  @Delete('transport/gps/purge')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TRANSPORT_MANAGER)
  purgeGps(@CurrentUser() user: any, @Query('olderThanDays') days?: number) {
    return this.ops.purgeOldGpsLogs(user, days ? Number(days) : 30);
  }

  @Get('library/books')
  listBooks(@CurrentUser() user: any) {
    return this.ops.listBooks(user);
  }

  @Post('library/books')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.LIBRARIAN)
  createBook(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createBook(user, body);
  }

  @Post('library/issue')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.LIBRARIAN)
  issueBook(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.issueBook(user, body);
  }

  @Get('hostel/rooms')
  listHostelRooms(@CurrentUser() user: any) {
    return this.ops.listHostelRooms(user);
  }

  @Post('hostel/rooms')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.HOSTEL_WARDEN)
  createHostelRoom(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createHostelRoom(user, body);
  }

  @Get('inventory')
  listInventory(@CurrentUser() user: any) {
    return this.ops.listInventory(user);
  }

  @Post('inventory/items')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.LAB_ASSISTANT, UserRole.ACCOUNTANT)
  createInventoryItem(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createInventoryItem(user, body);
  }

  @Get('health-safety')
  listHealthAndSafety(@CurrentUser() user: any) {
    return this.ops.listHealthAndSafety(user);
  }

  @Post('visitors')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.RECEPTIONIST)
  createVisitorPass(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createVisitorPass(user, body);
  }

  @Post('clinic')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.STAFF)
  createClinicRecord(@CurrentUser() user: any, @Body() body: any) {
    return this.ops.createClinicRecord(user, body);
  }
}
