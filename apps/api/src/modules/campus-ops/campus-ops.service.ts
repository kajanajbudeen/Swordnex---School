import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { RedisQueueService } from '../realtime/redis-queue.service';
import { haversineDistanceMeters } from '../../common/crypto/security.util';

@Injectable()
export class CampusOpsService {
  constructor(
    private prisma: PrismaService,
    private realtime: RealtimeGateway,
    private redisQueue: RedisQueueService,
  ) {}

  private resolveInstitutionId(user: any, requested?: string): string {
    const id = requested || user.institutionId;
    if (!id) throw new BadRequestException('institutionId is required');
    return id;
  }

  private async verifyInstitution(institutionId: string, user: any) {
    const inst = await this.prisma.institution.findUnique({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');
    if (user.role !== UserRole.SUPER_ADMIN && inst.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    return inst;
  }

  // ---- Communication, Real-time Messaging & Omnichannel Delivery ----
  async listAnnouncements(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    if (user.tenantId && !isSuperAdmin) {
      const cached = await this.redisQueue.getTenantCache(user.tenantId, 'ops', 'announcements');
      if (cached) return cached;
    }
    const items = await this.prisma.announcement.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    if (user.tenantId && !isSuperAdmin) {
      await this.redisQueue.setTenantCache(user.tenantId, 'ops', 'announcements', items, 60);
    }
    return items;
  }

  async createAnnouncement(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const ann = await this.prisma.announcement.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        title: dto.title,
        body: dto.body,
        targetRole: dto.targetRole || 'ALL',
        channel: dto.channel || 'IN_APP',
        isPublic: Boolean(dto.isPublic),
        createdById: user.id,
      },
    });
    await this.redisQueue.invalidateTenantNamespace(inst.tenantId, 'ops');
    this.realtime.emitToTenant(inst.tenantId, 'announcement.created', ann);
    return { success: true, data: ann };
  }

  async listMessages(user: any) {
    return this.prisma.message.findMany({
      where: {
        ...(user.role !== UserRole.SUPER_ADMIN ? { tenantId: user.tenantId } : {}),
        OR: [{ senderId: user.id }, { recipientId: user.id }],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async sendMessage(user: any, dto: { recipientId: string; subject: string; body: string }) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const recipient = await this.prisma.user.findUnique({ where: { id: dto.recipientId } });
    if (!recipient || (user.role !== UserRole.SUPER_ADMIN && recipient.tenantId !== user.tenantId)) {
      throw new ForbiddenException('Recipient not found within tenant boundary');
    }

    const msg = await this.prisma.message.create({
      data: {
        tenantId: user.tenantId,
        senderId: user.id,
        recipientId: recipient.id,
        subject: dto.subject,
        body: dto.body,
      },
    });
    this.realtime.emitToUser(recipient.id, 'message.received', msg);
    return { success: true, data: msg };
  }

  async getNotificationPreferences(user: any) {
    return this.prisma.notificationPreference.upsert({
      where: { userId: user.id },
      update: {},
      create: { tenantId: user.tenantId || 'PLATFORM', userId: user.id },
    });
  }

  async updateNotificationPreferences(user: any, dto: any) {
    return this.prisma.notificationPreference.upsert({
      where: { userId: user.id },
      update: {
        ...(dto.emailEnabled !== undefined ? { emailEnabled: Boolean(dto.emailEnabled) } : {}),
        ...(dto.smsEnabled !== undefined ? { smsEnabled: Boolean(dto.smsEnabled) } : {}),
        ...(dto.whatsappEnabled !== undefined ? { whatsappEnabled: Boolean(dto.whatsappEnabled) } : {}),
        ...(dto.pushEnabled !== undefined ? { pushEnabled: Boolean(dto.pushEnabled) } : {}),
        ...(dto.quietHoursStart !== undefined ? { quietHoursStart: dto.quietHoursStart } : {}),
        ...(dto.quietHoursEnd !== undefined ? { quietHoursEnd: dto.quietHoursEnd } : {}),
      },
      create: {
        tenantId: user.tenantId || 'PLATFORM',
        userId: user.id,
        emailEnabled: dto.emailEnabled ?? true,
        smsEnabled: dto.smsEnabled ?? true,
        whatsappEnabled: dto.whatsappEnabled ?? true,
        pushEnabled: dto.pushEnabled ?? true,
      },
    });
  }

  async dispatchNotification(
    user: any,
    dto: { recipientUserId?: string; recipientAddress: string; channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP' | 'PUSH'; subject?: string; body: string },
  ) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const queueMeta = await this.redisQueue.enqueueJob('dispatch_notification', { ...dto, tenantId: user.tenantId });

    let status = 'QUEUED';
    let lastError: string | null = null;
    let providerResponse: any = { queuedVia: queueMeta.queuedVia };
    let sentAt: Date | null = null;

    if (dto.channel === 'IN_APP') {
      if (dto.recipientUserId) {
        this.realtime.emitToUser(dto.recipientUserId, 'notification.received', { subject: dto.subject, body: dto.body });
      } else {
        this.realtime.emitToTenant(user.tenantId, 'notification.received', { subject: dto.subject, body: dto.body });
      }
      status = 'DELIVERED';
      sentAt = new Date();
    } else if (dto.channel === 'EMAIL') {
      if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        try {
          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: Number(process.env.SMTP_PORT || 587) === 465,
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
          });
          const info = await transporter.sendMail({
            from: process.env.SMTP_USER,
            to: dto.recipientAddress,
            subject: dto.subject || 'SwordNex EduOS Notification',
            text: dto.body,
          });
          status = 'SENT';
          sentAt = new Date();
          providerResponse = { ...providerResponse, messageId: info.messageId };
        } catch (err: any) {
          status = 'FAILED';
          lastError = err.message;
        }
      } else {
        status = 'BLOCKED_CREDENTIALS';
        lastError = 'SMTP_HOST, SMTP_USER, and SMTP_PASS are required for live email delivery';
      }
    } else if (dto.channel === 'SMS') {
      if (process.env.SMS_API_URL && process.env.SMS_API_KEY) {
        const res = await fetch(process.env.SMS_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SMS_API_KEY}` },
          body: JSON.stringify({ to: dto.recipientAddress, message: dto.body }),
        });
        status = res.ok ? 'SENT' : 'FAILED';
        sentAt = res.ok ? new Date() : null;
        if (!res.ok) lastError = `SMS gateway HTTP ${res.status}`;
      } else {
        status = 'BLOCKED_CREDENTIALS';
        lastError = 'SMS_API_URL and SMS_API_KEY are required for live SMS delivery';
      }
    } else if (dto.channel === 'WHATSAPP') {
      if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
        const res = await fetch(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
          body: JSON.stringify({ messaging_product: 'whatsapp', to: dto.recipientAddress, type: 'text', text: { body: dto.body } }),
        });
        status = res.ok ? 'SENT' : 'FAILED';
        sentAt = res.ok ? new Date() : null;
        if (!res.ok) lastError = `WhatsApp Cloud API HTTP ${res.status}`;
      } else {
        status = 'BLOCKED_CREDENTIALS';
        lastError = 'WHATSAPP_TOKEN and WHATSAPP_PHONE_ID are required for WhatsApp Business API';
      }
    } else if (dto.channel === 'PUSH') {
      if (process.env.FCM_SERVER_KEY) {
        status = 'QUEUED';
        lastError = 'FCM token topic dispatch prepared';
      } else {
        status = 'BLOCKED_CREDENTIALS';
        lastError = 'FCM_SERVER_KEY is required for mobile push notifications';
      }
    }

    const delivery = await this.prisma.notificationDelivery.create({
      data: {
        tenantId: user.tenantId,
        institutionId: user.institutionId || null,
        recipientUserId: dto.recipientUserId || null,
        recipientAddress: dto.recipientAddress,
        channel: dto.channel,
        subject: dto.subject || null,
        body: dto.body,
        status,
        lastError,
        providerResponse,
        sentAt,
      },
    });

    return { success: status === 'DELIVERED' || status === 'SENT', data: delivery };
  }

  async listDeliveries(user: any) {
    return this.prisma.notificationDelivery.findMany({
      where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async retryDelivery(user: any, id: string) {
    const existing = await this.prisma.notificationDelivery.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Delivery record not found');
    if (user.role !== UserRole.SUPER_ADMIN && existing.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant retry denied');
    }
    if (existing.retryCount >= existing.maxRetries) {
      throw new BadRequestException('Max retry limit reached');
    }

    await this.prisma.notificationDelivery.update({
      where: { id },
      data: { retryCount: { increment: 1 } },
    });

    return this.dispatchNotification(user, {
      recipientUserId: existing.recipientUserId || undefined,
      recipientAddress: existing.recipientAddress,
      channel: existing.channel as any,
      subject: existing.subject || undefined,
      body: existing.body,
    });
  }

  // ---- Transport, Routes, Geofencing, Parent Tracking & Retention ----
  async listVehicles(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.transportVehicle.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { routes: true, gpsLogs: { take: 5, orderBy: { recordedAt: 'desc' } } },
    });
  }

  async createVehicle(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const v = await this.prisma.transportVehicle.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        vehicleNumber: dto.vehicleNumber,
        capacity: Number(dto.capacity || 40),
        driverName: dto.driverName,
        driverPhone: dto.driverPhone,
        gpsDeviceId: dto.gpsDeviceId || null,
        insuranceExpiry: dto.insuranceExpiry ? new Date(dto.insuranceExpiry) : null,
        maintenanceDueDate: dto.maintenanceDueDate ? new Date(dto.maintenanceDueDate) : null,
      },
    });
    return { success: true, data: v };
  }

  async createRoute(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const route = await this.prisma.transportRoute.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        vehicleId: dto.vehicleId || null,
        routeName: dto.routeName,
        startPoint: dto.startPoint,
        endPoint: dto.endPoint,
        stopsJson: dto.stopsJson || [],
        destinationLat: dto.destinationLat !== undefined ? Number(dto.destinationLat) : null,
        destinationLng: dto.destinationLng !== undefined ? Number(dto.destinationLng) : null,
        geofenceRadiusMeters: Number(dto.geofenceRadiusMeters || 250),
        monthlyFee: Number(dto.monthlyFee || 0),
      },
    });
    return { success: true, data: route };
  }

  async logGps(user: any, dto: { vehicleId: string; latitude: number; longitude: number; speedKmh?: number }) {
    const vehicle = await this.prisma.transportVehicle.findUnique({
      where: { id: dto.vehicleId },
      include: { routes: true },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    if (user.role !== UserRole.SUPER_ADMIN && vehicle.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant GPS update forbidden');
    }

    const lat = Number(dto.latitude);
    const lng = Number(dto.longitude);
    const log = await this.prisma.transportGpsLog.create({
      data: {
        tenantId: vehicle.tenantId,
        vehicleId: vehicle.id,
        latitude: lat,
        longitude: lng,
        speedKmh: Number(dto.speedKmh || 0),
      },
    });

    this.realtime.emitToTenant(vehicle.tenantId, 'transport.gps', {
      vehicleId: vehicle.id,
      vehicleNumber: vehicle.vehicleNumber,
      latitude: lat,
      longitude: lng,
      speedKmh: log.speedKmh,
      recordedAt: log.recordedAt,
    });

    // Geofenced Arrival Check
    const geofenceTriggers: any[] = [];
    for (const route of vehicle.routes) {
      if (route.destinationLat !== null && route.destinationLng !== null) {
        const dist = haversineDistanceMeters(lat, lng, route.destinationLat, route.destinationLng);
        if (dist <= route.geofenceRadiusMeters) {
          const event = {
            routeId: route.id,
            routeName: route.routeName,
            distanceMeters: Math.round(dist),
            message: `Vehicle ${vehicle.vehicleNumber} entered arrival geofence (${Math.round(dist)}m) for ${route.routeName}`,
          };
          geofenceTriggers.push(event);
          this.realtime.emitToTenant(vehicle.tenantId, 'transport.geofence_arrival', event);
        }
      }
    }

    return { success: true, data: log, geofenceTriggers };
  }

  async getParentTransportView(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.transportRoute.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: {
        vehicle: {
          include: { gpsLogs: { take: 1, orderBy: { recordedAt: 'desc' } } },
        },
      },
    });
  }

  async getMaintenanceAlerts(user: any) {
    const in14Days = new Date(Date.now() + 14 * 86400000);
    return this.prisma.transportVehicle.findMany({
      where: {
        ...(user.role !== UserRole.SUPER_ADMIN ? { tenantId: user.tenantId } : {}),
        OR: [{ maintenanceDueDate: { lte: in14Days } }, { insuranceExpiry: { lte: in14Days } }],
      },
    });
  }

  async purgeOldGpsLogs(user: any, olderThanDays = 30) {
    const cutoff = new Date(Date.now() - Math.max(1, Number(olderThanDays)) * 86400000);
    const res = await this.prisma.transportGpsLog.deleteMany({
      where: {
        ...(user.role !== UserRole.SUPER_ADMIN ? { tenantId: user.tenantId } : {}),
        recordedAt: { lt: cutoff },
      },
    });
    return { success: true, purgedCount: res.count, retentionDays: olderThanDays };
  }

  // ---- Library, Hostel, Inventory & Health/Safety ----
  async listBooks(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.libraryBook.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { transactions: { where: { status: 'ISSUED' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createBook(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const copies = Number(dto.totalCopies || 1);
    const book = await this.prisma.libraryBook.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        isbn: dto.isbn || null,
        title: dto.title,
        author: dto.author,
        category: dto.category || 'GENERAL',
        totalCopies: copies,
        availableCopies: copies,
        rackLocation: dto.rackLocation || null,
      },
    });
    return { success: true, data: book };
  }

  async issueBook(user: any, dto: { bookId: string; studentId: string; dueDays?: number }) {
    const book = await this.prisma.libraryBook.findUnique({ where: { id: dto.bookId } });
    if (!book) throw new NotFoundException('Book not found');
    if (user.role !== UserRole.SUPER_ADMIN && book.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    if (book.availableCopies < 1) throw new BadRequestException('No copies available');

    const dueDate = new Date(Date.now() + Number(dto.dueDays || 14) * 24 * 60 * 60 * 1000);
    const loan = await this.prisma.$transaction(async (tx) => {
      await tx.libraryBook.update({ where: { id: book.id }, data: { availableCopies: { decrement: 1 } } });
      return tx.libraryTransaction.create({
        data: { tenantId: book.tenantId, bookId: book.id, studentId: dto.studentId, dueDate, status: 'ISSUED' },
      });
    });
    return { success: true, data: loan };
  }

  async listHostelRooms(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.hostelRoom.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      include: { allocations: { include: { student: { select: { firstName: true, lastName: true, admissionNo: true } } } } },
    });
  }

  async createHostelRoom(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const room = await this.prisma.hostelRoom.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        hostelName: dto.hostelName,
        roomNumber: dto.roomNumber,
        capacity: Number(dto.capacity || 2),
        monthlyFee: Number(dto.monthlyFee || 4500),
      },
    });
    return { success: true, data: room };
  }

  async listInventory(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const [items, purchaseOrders] = await Promise.all([
      this.prisma.inventoryItem.findMany({ where: isSuperAdmin ? {} : { tenantId: user.tenantId } }),
      this.prisma.purchaseOrder.findMany({ where: isSuperAdmin ? {} : { tenantId: user.tenantId } }),
    ]);
    return { items, purchaseOrders };
  }

  async createInventoryItem(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const item = await this.prisma.inventoryItem.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        itemCode: dto.itemCode || `INV-${Date.now().toString().slice(-5)}`,
        name: dto.name,
        category: dto.category || 'LAB',
        quantity: Number(dto.quantity || 1),
        unitPrice: Number(dto.unitPrice || 0),
        location: dto.location || null,
      },
    });
    return { success: true, data: item };
  }

  async listHealthAndSafety(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const filter = isSuperAdmin ? {} : { tenantId: user.tenantId };
    const [clinicRecords, visitorPasses] = await Promise.all([
      this.prisma.clinicRecord.findMany({
        where: filter,
        include: { student: { select: { firstName: true, lastName: true, admissionNo: true } } },
        orderBy: { visitDate: 'desc' },
      }),
      this.prisma.visitorPass.findMany({ where: filter, orderBy: { checkIn: 'desc' } }),
    ]);
    return { clinicRecords, visitorPasses };
  }

  async createVisitorPass(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const pass = await this.prisma.visitorPass.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        passNumber: `VP-${Date.now().toString().slice(-6)}`,
        visitorName: dto.visitorName,
        phone: dto.phone,
        purpose: dto.purpose,
        personToMeet: dto.personToMeet,
      },
    });
    return { success: true, data: pass };
  }

  async createClinicRecord(user: any, dto: any) {
    const inst = await this.verifyInstitution(this.resolveInstitutionId(user, dto.institutionId), user);
    const rec = await this.prisma.clinicRecord.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        studentId: dto.studentId,
        symptoms: dto.symptoms,
        diagnosis: dto.diagnosis || null,
        treatmentGiven: dto.treatmentGiven,
        attendingNurse: dto.attendingNurse || `${user.firstName} ${user.lastName}`,
        parentNotified: Boolean(dto.parentNotified),
      },
    });
    return { success: true, data: rec };
  }
}
