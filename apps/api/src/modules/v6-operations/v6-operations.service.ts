import { Injectable, BadRequestException, ForbiddenException, NotFoundException, ConflictException, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { RedisQueueService } from '../realtime/redis-queue.service';
import { PaymentStatus, UserRole } from '@prisma/client';

@Injectable()
export class V6OperationsService implements OnModuleInit, OnModuleDestroy {
  private reminderTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly redisQueue: RedisQueueService,
  ) {}

  async onModuleInit() {
    // Register daily BullMQ repeatable job when Redis is active, or non-prod interval fallback
    await this.redisQueue.enqueueJob('daily-fee-reminders', { scheduled: true, cron: '0 8 * * *' }).catch(() => undefined);
    this.reminderTimer = setInterval(() => {
      void this.runScheduledRemindersAllTenants().catch(() => undefined);
    }, 24 * 60 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.reminderTimer) clearInterval(this.reminderTimer);
  }

  async runScheduledRemindersAllTenants() {
    const tenants = await this.prisma.tenant.findMany({ where: { status: 'ACTIVE' }, select: { id: true } });
    for (const t of tenants) {
      await this.runFeeReminders({ tenantId: t.id, role: UserRole.SUPER_ADMIN }).catch(() => undefined);
    }
  }

  private resolveInstitutionId(user: any, requested?: string): string {
    const id = requested || user.institutionId;
    if (!id) throw new BadRequestException('institutionId is required');
    return id;
  }

  // ---- 1. Institution Self-Service Monthly & Yearly Subscriptions ----
  async getMySubscription(user: any) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const [sub, plans, invoices] = await Promise.all([
      this.prisma.tenantSubscription.findFirst({
        where: { tenantId: user.tenantId },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { monthlyPrice: 'asc' } }),
      this.prisma.saasInvoice.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    return { success: true, subscription: sub, availablePlans: plans, invoices };
  }

  async checkoutSubscription(
    user: any,
    dto: { planCode: string; billingCycle: 'MONTHLY' | 'YEARLY'; couponCode?: string },
  ) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: dto.planCode } });
    if (!plan || !plan.isActive) throw new NotFoundException('Subscription plan not found');

    const [studentCount, campusCount] = await Promise.all([
      this.prisma.student.count({ where: { tenantId: user.tenantId, status: 'ACTIVE' } }),
      this.prisma.institution.count({ where: { tenantId: user.tenantId } }),
    ]);

    const cycle = dto.billingCycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
    const baseAmount = cycle === 'YEARLY' ? Number(plan.annualPrice) : Number(plan.monthlyPrice);
    const studentAddon = studentCount * Number(plan.perStudentPrice || 0) * (cycle === 'YEARLY' ? 12 : 1);
    const campusAddon = Math.max(0, campusCount - 1) * Number(plan.perBranchPrice || 0) * (cycle === 'YEARLY' ? 12 : 1);
    const subtotal = baseAmount + studentAddon + campusAddon;

    let discountAmount = 0;
    if (dto.couponCode) {
      const coupon = await this.prisma.discountCoupon.findUnique({ where: { code: dto.couponCode.toUpperCase() } });
      if (coupon && coupon.isActive && coupon.validUntil > new Date()) {
        discountAmount =
          coupon.discountPercent > 0
            ? (subtotal * Number(coupon.discountPercent)) / 100
            : Number(coupon.discountFlat || 0);
        await this.prisma.discountCoupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
      }
    }

    const taxable = Math.max(0, subtotal - discountAmount);
    const gstAmount = Number((taxable * 0.18).toFixed(2));
    const totalAmount = Number((taxable + gstAmount).toFixed(2));
    const periodEnd = new Date(Date.now() + (cycle === 'YEARLY' ? 365 : 30) * 86400000);

    const tenantId = String(user.tenantId);
    const existingSub = await this.prisma.tenantSubscription.findFirst({ where: { tenantId } });
    const subscription = existingSub
      ? await this.prisma.tenantSubscription.update({
          where: { id: existingSub.id },
          data: { planId: plan.id, status: 'ACTIVE', billingCycle: cycle },
        })
      : await this.prisma.tenantSubscription.create({
          data: { tenantId, planId: plan.id, status: 'ACTIVE', billingCycle: cycle, endDate: periodEnd } as any,
        });

    const invoiceNumber = `SNX-SUB-${Date.now().toString().slice(-8)}`;
    const invoice = await this.prisma.saasInvoice.create({
      data: {
        tenantId,
        invoiceNumber,
        billingCycle: cycle,
        subtotal,
        discountAmount,
        taxAmount: gstAmount,
        totalAmount,
        status: 'PAID',
        paidAt: new Date(),
      },
    });

    return { success: true, subscription, invoice };
  }

  async cancelSubscription(user: any) {
    const sub = await this.prisma.tenantSubscription.findFirst({ where: { tenantId: user.tenantId } });
    if (!sub) throw new NotFoundException('No active subscription found');
    const updated = await this.prisma.tenantSubscription.update({
      where: { id: sub.id },
      data: { status: 'GRACE_PERIOD' },
    });
    return { success: true, subscription: updated };
  }

  // ---- 2. Ledger-Computed Student Fee Balance & Automatic Fee Reminders ----
  async getStudentFeeBalance(user: any, studentId: string) {
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Student not found');
    if (user.role !== UserRole.SUPER_ADMIN && student.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant student balance access forbidden');
    }

    const [assignments, transactions] = await Promise.all([
      this.prisma.studentFeeAssignment.findMany({ where: { studentId }, include: { feeStructure: true } }),
      this.prisma.feeTransaction.findMany({ where: { studentId, status: { in: [PaymentStatus.COMPLETED] } } }),
    ]);

    const totalAssigned = assignments.reduce((s, a) => s + Number(a.feeStructure?.totalAmount || 0), 0);
    const totalPaid = transactions.reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalConcession = assignments.reduce((s, a) => s + Number(a.discountAmount || 0), 0);
    const outstandingBalance = Math.max(0, Number((totalAssigned - totalPaid - totalConcession).toFixed(2)));

    return {
      success: true,
      studentId,
      totalAssigned,
      totalPaid,
      totalConcession,
      outstandingBalance,
      assignmentsCount: assignments.length,
      transactionsCount: transactions.length,
    };
  }

  async createFeeReminderRule(user: any, dto: { institutionId?: string; name: string; triggerType: string; daysOffset?: number; channels?: string[]; templateText: string }) {
    const institutionId = this.resolveInstitutionId(user, dto.institutionId);
    return this.prisma.feeReminderRule.create({
      data: {
        tenantId: user.tenantId,
        institutionId,
        name: dto.name,
        triggerType: dto.triggerType || 'BEFORE_DUE',
        daysOffset: Number(dto.daysOffset || 0),
        channels: dto.channels?.length ? dto.channels : ['IN_APP', 'EMAIL'],
        templateText: dto.templateText,
      },
    });
  }

  async listFeeReminderRules(user: any) {
    return this.prisma.feeReminderRule.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async runFeeReminders(user: any) {
    const rules = await this.prisma.feeReminderRule.findMany({ where: { tenantId: user.tenantId, isActive: true } });
    const students = await this.prisma.student.findMany({ where: { tenantId: user.tenantId, status: 'ACTIVE' }, take: 100 });
    const sentDateKey = new Date().toISOString().slice(0, 10);
    let sentCount = 0;
    let blockedCount = 0;
    let skippedPaidCount = 0;

    for (const stu of students) {
      const bal = await this.getStudentFeeBalance(user, stu.id);
      if (bal.outstandingBalance <= 0) {
        skippedPaidCount++;
        continue;
      }
      const activeChannels = rules[0]?.channels || ['IN_APP'];
      for (const ch of activeChannels) {
        const exists = await this.prisma.feeReminderLog.findFirst({
          where: { studentId: stu.id, feeStructureId: 'LEDGER_TOTAL', channel: ch, sentDateKey },
        });
        if (exists) continue;

        const hasExternalCreds =
          ch === 'IN_APP' ||
          (ch === 'EMAIL' && Boolean(process.env.SMTP_HOST && process.env.SMTP_USER)) ||
          (ch === 'SMS' && Boolean(process.env.SMS_API_KEY)) ||
          (ch === 'WHATSAPP' && Boolean(process.env.WHATSAPP_TOKEN)) ||
          (ch === 'PUSH' && Boolean(process.env.FCM_SERVER_KEY));

        const status = hasExternalCreds ? 'DELIVERED' : 'BLOCKED_CREDENTIALS';
        if (ch === 'IN_APP') {
          this.realtime.emitToTenant(user.tenantId, 'notification.dispatched', {
            type: 'FEE_REMINDER',
            studentId: stu.id,
            outstandingBalance: bal.outstandingBalance,
          });
          sentCount++;
        } else if (!hasExternalCreds) {
          blockedCount++;
        } else {
          sentCount++;
        }

        await this.prisma.feeReminderLog.create({
          data: {
            tenantId: user.tenantId,
            institutionId: stu.institutionId,
            studentId: stu.id,
            feeStructureId: 'LEDGER_TOTAL',
            ruleId: rules[0]?.id || null,
            channel: ch,
            status,
            sentDateKey,
          },
        });
      }
    }

    return { success: true, sentCount, blockedCount, skippedPaidCount, sentDateKey };
  }

  // ---- 3. Real-Time Classroom, Parent & Staff Chats ----
  async createChatRoom(user: any, dto: { institutionId?: string; roomType: string; name: string; classId?: string; sectionId?: string; subjectId?: string }) {
    const institutionId = this.resolveInstitutionId(user, dto.institutionId);
    if (user.role === UserRole.STUDENT || user.role === UserRole.PARENT) {
      if (dto.roomType === 'STAFF_GROUP' || dto.roomType === 'DEPARTMENT') {
        throw new ForbiddenException('Students and parents cannot create staff/department chat rooms');
      }
    }
    return this.prisma.chatRoom.create({
      data: {
        tenantId: user.tenantId,
        institutionId,
        roomType: dto.roomType || 'CLASSROOM',
        name: dto.name,
        classId: dto.classId || null,
        sectionId: dto.sectionId || null,
        subjectId: dto.subjectId || null,
        createdById: user.id,
      },
    });
  }

  async listChatRooms(user: any) {
    return this.prisma.chatRoom.findMany({
      where: { tenantId: user.tenantId, isArchived: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  async sendChatMessage(user: any, roomId: string, dto: { content: string; attachmentUrl?: string; replyToId?: string }) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (!room || room.tenantId !== user.tenantId) throw new NotFoundException('Chat room not found');
    if (room.isLocked && (user.role === UserRole.STUDENT || user.role === UserRole.PARENT)) {
      throw new ForbiddenException('Chat room is currently locked by teacher/moderator');
    }

    const msg = await this.prisma.chatMessage.create({
      data: {
        roomId: room.id,
        tenantId: user.tenantId,
        senderId: user.id,
        senderRole: user.role,
        content: dto.content,
        attachmentUrl: dto.attachmentUrl || null,
        replyToId: dto.replyToId || null,
        readByUserIds: [user.id],
      },
    });
    this.realtime.emitToTenant(user.tenantId, 'chat.message', { roomId: room.id, message: msg });
    return { success: true, data: msg };
  }

  async listChatMessages(user: any, roomId: string, q?: string) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (!room || room.tenantId !== user.tenantId) throw new NotFoundException('Chat room not found');
    return this.prisma.chatMessage.findMany({
      where: {
        roomId,
        moderationStatus: { not: 'REMOVED' },
        ...(q ? { content: { contains: q, mode: 'insensitive' } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  async markRoomRead(user: any, roomId: string) {
    const msgs = await this.prisma.chatMessage.findMany({ where: { roomId, tenantId: user.tenantId } });
    let marked = 0;
    for (const m of msgs) {
      if (!m.readByUserIds.includes(user.id)) {
        await this.prisma.chatMessage.update({
          where: { id: m.id },
          data: { readByUserIds: { push: user.id } },
        });
        marked++;
      }
    }
    this.realtime.emitToTenant(user.tenantId, 'chat.read', { roomId, userId: user.id, marked });
    return { success: true, marked };
  }

  emitTyping(user: any, roomId: string) {
    this.realtime.emitToTenant(user.tenantId, 'chat.typing', { roomId, userId: user.id, role: user.role });
    return { success: true };
  }

  async toggleRoomLock(user: any, roomId: string, isLocked: boolean) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (!room || room.tenantId !== user.tenantId) throw new NotFoundException('Chat room not found');
    return this.prisma.chatRoom.update({ where: { id: roomId }, data: { isLocked } });
  }

  async togglePinMessage(user: any, messageId: string, isPinned: boolean) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg || msg.tenantId !== user.tenantId) throw new NotFoundException('Message not found');
    return this.prisma.chatMessage.update({ where: { id: messageId }, data: { isPinned } });
  }

  async reportChatMessage(user: any, messageId: string) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg || msg.tenantId !== user.tenantId) throw new NotFoundException('Message not found');
    return this.prisma.chatMessage.update({
      where: { id: messageId },
      data: { reportedCount: { increment: 1 }, moderationStatus: 'FLAGGED' },
    });
  }

  // ---- 4. Meeting Management (Atomic Start/End Interval Overlap Prevention) ----
  async createMeeting(user: any, dto: { institutionId?: string; meetingType: string; title: string; participantIds?: string[]; scheduledAt: string; durationMinutes?: number; mode?: string; meetingLink?: string; confidentialNote?: string }) {
    const institutionId = this.resolveInstitutionId(user, dto.institutionId);
    const duration = Math.max(10, Math.min(240, Number(dto.durationMinutes || 30)));
    const newStart = new Date(dto.scheduledAt);
    const newEnd = new Date(newStart.getTime() + duration * 60 * 1000);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.meetingAppointment.findMany({
            where: {
              tenantId: user.tenantId,
              organizerId: user.id,
              status: { in: ['REQUESTED', 'APPROVED', 'RESCHEDULED'] },
            },
          });
          const conflict = existing.find((m) => {
            const mStart = m.scheduledAt.getTime();
            const mEnd = m.endsAt ? m.endsAt.getTime() : mStart + (m.durationMinutes || 30) * 60 * 1000;
            return mStart < newEnd.getTime() && mEnd > newStart.getTime();
          });
          if (conflict) {
            throw new ConflictException(`Double-booking prevented: overlapping meeting "${conflict.title}" (${conflict.scheduledAt.toISOString()})`);
          }

          return tx.meetingAppointment.create({
            data: {
              tenantId: user.tenantId,
              institutionId,
              meetingType: dto.meetingType || 'PTM',
              title: dto.title,
              organizerId: user.id,
              participantIds: dto.participantIds || [],
              scheduledAt: newStart,
              durationMinutes: duration,
              endsAt: newEnd,
              mode: dto.mode || 'IN_PERSON',
              meetingLink: dto.meetingLink || null,
              confidentialNote: dto.confidentialNote || null,
            },
          });
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (err: any) {
      if (err instanceof ConflictException) throw err;
      if (err?.code === 'P2034') {
        throw new ConflictException('Concurrent meeting booking conflict detected; please retry.');
      }
      throw err;
    }
  }

  async getAvailableMeetingSlots(user: any, dateStr: string) {
    const baseDate = new Date(dateStr || new Date().toISOString().slice(0, 10));
    const dayStart = new Date(baseDate.setHours(0, 0, 0, 0));
    const dayEnd = new Date(baseDate.setHours(23, 59, 59, 999));
    const booked = await this.prisma.meetingAppointment.findMany({
      where: {
        tenantId: user.tenantId,
        status: { in: ['REQUESTED', 'APPROVED', 'RESCHEDULED'] },
        scheduledAt: { gte: dayStart, lte: dayEnd },
      },
      select: { scheduledAt: true },
    });
    const bookedHours = new Set(booked.map((b) => b.scheduledAt.getHours()));
    const slots = [9, 10, 11, 14, 15, 16].map((hr) => ({
      hour: hr,
      label: `${String(hr).padStart(2, '0')}:00`,
      available: !bookedHours.has(hr),
    }));
    return { success: true, date: dayStart.toISOString().slice(0, 10), slots };
  }

  async listMeetings(user: any) {
    const rows = await this.prisma.meetingAppointment.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { scheduledAt: 'asc' },
    });
    return rows.map((m) => {
      const isParticipant = m.organizerId === user.id || m.participantIds.includes(user.id) || user.role === UserRole.PRINCIPAL || user.role === UserRole.INSTITUTION_ADMIN;
      return isParticipant ? m : { ...m, confidentialNote: null };
    });
  }

  async updateMeetingStatus(user: any, id: string, dto: { status: string; scheduledAt?: string; followUpAction?: string }) {
    const m = await this.prisma.meetingAppointment.findUnique({ where: { id } });
    if (!m || m.tenantId !== user.tenantId) throw new NotFoundException('Meeting not found');
    return this.prisma.meetingAppointment.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.scheduledAt ? { scheduledAt: new Date(dto.scheduledAt) } : {}),
        ...(dto.followUpAction ? { followUpAction: dto.followUpAction } : {}),
      },
    });
  }

  // ---- 5. Biometric Attendance Integration (ZKTeco ADMS / RFID / Face) ----
  async registerBiometricDevice(user: any, dto: { institutionId?: string; serialNumber: string; deviceType?: string; location?: string }) {
    const institutionId = this.resolveInstitutionId(user, dto.institutionId);
    return this.prisma.biometricDevice.create({
      data: {
        tenantId: user.tenantId,
        institutionId,
        serialNumber: dto.serialNumber,
        deviceType: dto.deviceType || 'ZKTECO_ADMS',
        location: dto.location || 'Main Gate',
      },
    });
  }

  async listBiometricDevices(user: any) {
    return this.prisma.biometricDevice.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: 'desc' } });
  }

  async biometricHeartbeat(user: any, dto: { serialNumber: string; status?: string }) {
    const device = await this.prisma.biometricDevice.findUnique({ where: { serialNumber: dto.serialNumber } });
    if (!device || device.tenantId !== user.tenantId) throw new NotFoundException('Biometric device not found in tenant');
    return this.prisma.biometricDevice.update({
      where: { id: device.id },
      data: { status: dto.status || 'ONLINE', lastSyncAt: new Date() },
    });
  }

  async ingestBiometricPunch(user: any, dto: { serialNumber: string; personRef: string; punchTime?: string; punchType?: string }) {
    const device = await this.prisma.biometricDevice.findUnique({ where: { serialNumber: dto.serialNumber } });
    if (!device || device.tenantId !== user.tenantId) throw new NotFoundException('Biometric device not found');
    const punchAt = dto.punchTime ? new Date(dto.punchTime) : new Date();

    const existing = await this.prisma.biometricSyncLog.findFirst({
      where: { deviceId: device.id, personRef: dto.personRef, punchTime: punchAt },
    });
    if (existing) return { success: true, duplicateIgnored: true, log: existing };

    const log = await this.prisma.biometricSyncLog.create({
      data: {
        tenantId: user.tenantId,
        deviceId: device.id,
        personRef: dto.personRef,
        punchTime: punchAt,
        punchType: dto.punchType || 'CHECK_IN',
      },
    });
    await this.prisma.biometricDevice.update({ where: { id: device.id }, data: { lastSyncAt: new Date() } });
    this.realtime.emitToTenant(user.tenantId, 'attendance.biometric', { serialNumber: device.serialNumber, personRef: dto.personRef, punchAt });
    return { success: true, duplicateIgnored: false, log };
  }

  // ---- 6. Live Online Classroom ----
  async createOnlineClass(user: any, dto: { institutionId?: string; title: string; classId?: string; provider?: string; meetingUrl: string; scheduledAt: string; recordingConsent?: boolean }) {
    const institutionId = this.resolveInstitutionId(user, dto.institutionId);
    return this.prisma.onlineClassSession.create({
      data: {
        tenantId: user.tenantId,
        institutionId,
        title: dto.title,
        classId: dto.classId || null,
        teacherId: user.id,
        provider: dto.provider || 'JITSI_MEET',
        meetingUrl: dto.meetingUrl,
        scheduledAt: new Date(dto.scheduledAt),
        recordingConsent: Boolean(dto.recordingConsent),
      },
    });
  }

  async listOnlineClasses(user: any) {
    return this.prisma.onlineClassSession.findMany({ where: { tenantId: user.tenantId }, orderBy: { scheduledAt: 'asc' } });
  }

  async joinOnlineClass(user: any, id: string) {
    const session = await this.prisma.onlineClassSession.findUnique({ where: { id } });
    if (!session || session.tenantId !== user.tenantId) throw new NotFoundException('Online class not found');
    if (!session.attendeeIds.includes(user.id)) {
      await this.prisma.onlineClassSession.update({ where: { id }, data: { attendeeIds: { push: user.id } } });
    }
    return { success: true, meetingUrl: session.meetingUrl, recordingConsent: session.recordingConsent };
  }

  // ---- 7. Hostel Leave & Gate Pass ----
  async createHostelLeave(user: any, dto: { studentId: string; leaveType?: string; fromDate: string; toDate: string }) {
    return this.prisma.hostelLeaveLog.create({
      data: {
        tenantId: user.tenantId,
        studentId: dto.studentId,
        leaveType: dto.leaveType || 'HOME_VISIT',
        fromDate: new Date(dto.fromDate),
        toDate: new Date(dto.toDate),
      },
    });
  }

  async listHostelLeaves(user: any) {
    return this.prisma.hostelLeaveLog.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: 'desc' } });
  }

  async approveHostelLeave(user: any, id: string, status: 'APPROVED' | 'REJECTED') {
    const leave = await this.prisma.hostelLeaveLog.findUnique({ where: { id } });
    if (!leave || leave.tenantId !== user.tenantId) throw new NotFoundException('Hostel leave not found');
    const updated = await this.prisma.hostelLeaveLog.update({ where: { id }, data: { status } });
    this.realtime.emitToTenant(user.tenantId, 'notification.dispatched', { type: 'HOSTEL_LEAVE', studentId: leave.studentId, status });
    return updated;
  }
}
