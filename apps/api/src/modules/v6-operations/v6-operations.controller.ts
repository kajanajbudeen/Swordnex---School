import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';
import { V6OperationsService } from './v6-operations.service';

@ApiTags('V6 Subscriptions, Fee Reminders, Chats & Meetings')
@Controller('v6')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@ApiBearerAuth()
export class V6OperationsController {
  constructor(private readonly service: V6OperationsService) {}

  @Get('subscriptions/my')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.INSTITUTION_OWNER, UserRole.TENANT_ADMIN)
  getMySubscription(@CurrentUser() user: any) {
    return this.service.getMySubscription(user);
  }

  @Post('subscriptions/checkout')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.INSTITUTION_OWNER, UserRole.TENANT_ADMIN)
  checkoutSubscription(@CurrentUser() user: any, @Body() body: any) {
    return this.service.checkoutSubscription(user, body);
  }

  @Post('subscriptions/cancel')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.INSTITUTION_OWNER)
  cancelSubscription(@CurrentUser() user: any) {
    return this.service.cancelSubscription(user);
  }

  @Get('finance/students/:studentId/balance')
  getStudentBalance(@CurrentUser() user: any, @Param('studentId') studentId: string) {
    return this.service.getStudentFeeBalance(user, studentId);
  }

  @Get('finance/reminders/rules')
  listReminderRules(@CurrentUser() user: any) {
    return this.service.listFeeReminderRules(user);
  }

  @Post('finance/reminders/rules')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT, UserRole.PRINCIPAL)
  createReminderRule(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createFeeReminderRule(user, body);
  }

  @Post('finance/reminders/run')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT)
  runReminders(@CurrentUser() user: any) {
    return this.service.runFeeReminders(user);
  }

  @Get('chats/rooms')
  listChatRooms(@CurrentUser() user: any) {
    return this.service.listChatRooms(user);
  }

  @Post('chats/rooms')
  createChatRoom(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createChatRoom(user, body);
  }

  @Get('chats/rooms/:roomId/messages')
  listChatMessages(@CurrentUser() user: any, @Param('roomId') roomId: string, @Query('q') q?: string) {
    return this.service.listChatMessages(user, roomId, q);
  }

  @Post('chats/rooms/:roomId/read')
  markRoomRead(@CurrentUser() user: any, @Param('roomId') roomId: string) {
    return this.service.markRoomRead(user, roomId);
  }

  @Post('chats/rooms/:roomId/typing')
  emitTyping(@CurrentUser() user: any, @Param('roomId') roomId: string) {
    return this.service.emitTyping(user, roomId);
  }

  @Post('chats/rooms/:roomId/messages')
  sendChatMessage(@CurrentUser() user: any, @Param('roomId') roomId: string, @Body() body: any) {
    return this.service.sendChatMessage(user, roomId, body);
  }

  @Patch('chats/rooms/:roomId/lock')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER, UserRole.CLASS_TEACHER)
  lockRoom(@CurrentUser() user: any, @Param('roomId') roomId: string, @Body() body: { isLocked: boolean }) {
    return this.service.toggleRoomLock(user, roomId, Boolean(body.isLocked));
  }

  @Patch('chats/messages/:id/pin')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER, UserRole.CLASS_TEACHER)
  pinMessage(@CurrentUser() user: any, @Param('id') id: string, @Body() body: { isPinned: boolean }) {
    return this.service.togglePinMessage(user, id, Boolean(body.isPinned));
  }

  @Post('chats/messages/:id/report')
  reportMessage(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.reportChatMessage(user, id);
  }

  @Get('meetings/slots')
  getMeetingSlots(@CurrentUser() user: any, @Query('date') date: string) {
    return this.service.getAvailableMeetingSlots(user, date);
  }

  @Get('meetings')
  listMeetings(@CurrentUser() user: any) {
    return this.service.listMeetings(user);
  }

  @Post('meetings')
  createMeeting(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createMeeting(user, body);
  }

  @Patch('meetings/:id/status')
  updateMeetingStatus(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.service.updateMeetingStatus(user, id, body);
  }

  @Get('biometric/devices')
  listBiometricDevices(@CurrentUser() user: any) {
    return this.service.listBiometricDevices(user);
  }

  @Post('biometric/devices')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL)
  registerBiometricDevice(@CurrentUser() user: any, @Body() body: any) {
    return this.service.registerBiometricDevice(user, body);
  }

  @Post('biometric/adms/heartbeat')
  biometricHeartbeat(@CurrentUser() user: any, @Body() body: any) {
    return this.service.biometricHeartbeat(user, body);
  }

  @Post('biometric/adms/punch')
  ingestBiometricPunch(@CurrentUser() user: any, @Body() body: any) {
    return this.service.ingestBiometricPunch(user, body);
  }

  @Get('online-classes')
  listOnlineClasses(@CurrentUser() user: any) {
    return this.service.listOnlineClasses(user);
  }

  @Post('online-classes')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER, UserRole.CLASS_TEACHER, UserRole.FACULTY)
  createOnlineClass(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createOnlineClass(user, body);
  }

  @Post('online-classes/:id/join')
  joinOnlineClass(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.joinOnlineClass(user, id);
  }

  @Get('hostel/leaves')
  listHostelLeaves(@CurrentUser() user: any) {
    return this.service.listHostelLeaves(user);
  }

  @Post('hostel/leaves')
  createHostelLeave(@CurrentUser() user: any, @Body() body: any) {
    return this.service.createHostelLeave(user, body);
  }

  @Patch('hostel/leaves/:id/approve')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.HOSTEL_WARDEN, UserRole.PRINCIPAL)
  approveHostelLeave(@CurrentUser() user: any, @Param('id') id: string, @Body() body: { status: 'APPROVED' | 'REJECTED' }) {
    return this.service.approveHostelLeave(user, id, body.status);
  }
}
