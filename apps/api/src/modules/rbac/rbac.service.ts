import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';

const PORTAL_METADATA: Record<string, { portalName: string; defaultRoute: string; widgets: string[]; confidentialStudentAccess: boolean }> = {
  SUPER_ADMIN: { portalName: 'Private SwordNex HQ', defaultRoute: '/swordnex-hq', widgets: ['MRR_ARR', 'TENANTS', 'AI_USAGE', 'BACKUPS', 'INCIDENTS'], confidentialStudentAccess: true },
  PLATFORM_ADMIN: { portalName: 'Platform Operations', defaultRoute: '/dashboard', widgets: ['TENANTS', 'VERIFICATION', 'USAGE'], confidentialStudentAccess: true },
  SUPPORT_ADMIN: { portalName: 'Support Desk (Privacy-Scoped)', defaultRoute: '/dashboard/compliance', widgets: ['HELPDESK_TICKETS', 'SYSTEM_HEALTH'], confidentialStudentAccess: false },
  INSTITUTION_OWNER: { portalName: 'Trustee Executive Portal', defaultRoute: '/dashboard', widgets: ['REVENUE', 'CAMPUSES', 'COMPLIANCE'], confidentialStudentAccess: true },
  INSTITUTION_ADMIN: { portalName: 'Institution Admin Workspace', defaultRoute: '/dashboard', widgets: ['STUDENTS', 'FEES', 'STAFF', 'MIGRATION', 'COMPLIANCE'], confidentialStudentAccess: true },
  TENANT_ADMIN: { portalName: 'Tenant Admin Workspace', defaultRoute: '/dashboard', widgets: ['INSTITUTIONS', 'USERS', 'BILLING'], confidentialStudentAccess: true },
  SCHOOL_MANAGEMENT: { portalName: 'Management Oversight', defaultRoute: '/dashboard', widgets: ['KPI_SUMMARY', 'FEE_COLLECTION', 'ATTENDANCE'], confidentialStudentAccess: true },
  CAMPUS_PRINCIPAL: { portalName: 'Campus Principal Portal', defaultRoute: '/dashboard', widgets: ['ATTENDANCE', 'EXAMS', 'APPROVALS', 'PTM'], confidentialStudentAccess: true },
  PRINCIPAL: { portalName: 'Principal Portal', defaultRoute: '/dashboard', widgets: ['ATTENDANCE', 'EXAMS', 'APPROVALS', 'CALENDAR'], confidentialStudentAccess: true },
  VICE_PRINCIPAL: { portalName: 'Vice Principal Portal', defaultRoute: '/dashboard/academics', widgets: ['TIMETABLE', 'DISCIPLINE', 'CLASSES'], confidentialStudentAccess: true },
  DEAN: { portalName: 'University Dean Portal', defaultRoute: '/dashboard/academics', widgets: ['COURSES', 'RESEARCH', 'ACCREDITATION'], confidentialStudentAccess: true },
  HOD: { portalName: 'Department Head Portal', defaultRoute: '/dashboard/academics', widgets: ['SUBJECTS', 'QUESTION_BANK', 'FACULTY_LOAD'], confidentialStudentAccess: true },
  TEACHER: { portalName: 'Teacher Portal', defaultRoute: '/dashboard/academics', widgets: ['MY_CLASSES', 'ATTENDANCE', 'HOMEWORK', 'AI_ASSISTANT'], confidentialStudentAccess: true },
  FACULTY: { portalName: 'Faculty Portal', defaultRoute: '/dashboard/academics', widgets: ['COURSES', 'ATTENDANCE', 'MARKS'], confidentialStudentAccess: true },
  CLASS_TEACHER: { portalName: 'Class Teacher Portal', defaultRoute: '/dashboard/students', widgets: ['CLASS_ROSTER', 'PTM', 'REPORT_CARDS'], confidentialStudentAccess: true },
  SUBJECT_TEACHER: { portalName: 'Subject Teacher Portal', defaultRoute: '/dashboard/academics', widgets: ['SUBJECT_LESSONS', 'MARKS_ENTRY'], confidentialStudentAccess: true },
  EXAM_CONTROLLER: { portalName: 'Examination Controller Portal', defaultRoute: '/dashboard/academics', widgets: ['EXAM_SCHEDULE', 'HALL_TICKETS', 'GRADING_SCALES'], confidentialStudentAccess: true },
  LIBRARIAN: { portalName: 'Library Management Portal', defaultRoute: '/dashboard/ops', widgets: ['BOOKS_CATALOG', 'CIRCULATION_LOANS'], confidentialStudentAccess: false },
  TRANSPORT_MANAGER: { portalName: 'Fleet & GPS Manager Portal', defaultRoute: '/dashboard/ops', widgets: ['LIVE_FLEET_GPS', 'GEOFENCES', 'MAINTENANCE'], confidentialStudentAccess: false },
  HOSTEL_WARDEN: { portalName: 'Hostel Warden Portal', defaultRoute: '/dashboard/ops', widgets: ['HOSTEL_ROOMS', 'BED_OCCUPANCY'], confidentialStudentAccess: false },
  LAB_ASSISTANT: { portalName: 'Lab & Inventory Portal', defaultRoute: '/dashboard/ops', widgets: ['LAB_INVENTORY', 'PURCHASE_ORDERS'], confidentialStudentAccess: false },
  STAFF: { portalName: 'Staff Workspace', defaultRoute: '/dashboard', widgets: ['ANNOUNCEMENTS', 'LEAVES', 'CALENDAR'], confidentialStudentAccess: false },
  STUDENT: { portalName: 'Student Learning Portal', defaultRoute: '/dashboard/academics', widgets: ['TIMETABLE', 'LMS', 'HOMEWORK', 'RESULTS', 'QR_ID', 'AI_TUTOR'], confidentialStudentAccess: false },
  PARENT: { portalName: 'Parent Portal', defaultRoute: '/dashboard/finance', widgets: ['CHILD_ATTENDANCE', 'FEE_DUES', 'BUS_GPS', 'PTM'], confidentialStudentAccess: false },
  ALUMNI: { portalName: 'Alumni Network Portal', defaultRoute: '/dashboard/career', widgets: ['ALUMNI_EVENTS', 'MENTORSHIP'], confidentialStudentAccess: false },
  ACCOUNTANT: { portalName: 'Finance & General Ledger Portal', defaultRoute: '/dashboard/finance', widgets: ['FEE_LEDGER', 'TRIAL_BALANCE', 'RECONCILIATION'], confidentialStudentAccess: false },
  HR_MANAGER: { portalName: 'HR & Payroll Portal', defaultRoute: '/dashboard/hr', widgets: ['STAFF_DIRECTORY', 'PAYROLL_RULES', 'LEAVES'], confidentialStudentAccess: false },
  RECEPTIONIST: { portalName: 'Front-Desk Reception Portal', defaultRoute: '/dashboard/ops', widgets: ['VISITOR_PASSES', 'INQUIRIES'], confidentialStudentAccess: false },
  ADMISSION_OFFICER: { portalName: 'Admissions CRM Portal', defaultRoute: '/dashboard/students', widgets: ['ADMISSION_PIPELINE', 'CONVERSION'], confidentialStudentAccess: true },
  PLACEMENT_OFFICER: { portalName: 'Career & Placement Portal', defaultRoute: '/dashboard/career', widgets: ['PLACEMENT_DRIVES', 'APPLICATIONS'], confidentialStudentAccess: false },
  CUSTOM_ROLE: { portalName: 'Custom Dynamic Portal', defaultRoute: '/dashboard', widgets: ['CUSTOM_MODULES'], confidentialStudentAccess: false },
};

@Injectable()
export class RbacService {
  constructor(private prisma: PrismaService) {}

  async listRoles(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.role.findMany({
      where: isSuperAdmin ? {} : { OR: [{ isSystem: true }, { tenantId: user.tenantId }] },
      include: { _count: { select: { permissions: true } }, permissions: { include: { permission: true } } },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
  }

  async listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  }

  async getMyPortalConfig(user: any) {
    const roleRow = await this.prisma.role.findFirst({
      where: { code: user.role },
      include: { permissions: { include: { permission: true } } },
    });
    const meta = PORTAL_METADATA[user.role] || PORTAL_METADATA.CUSTOM_ROLE;
    return {
      role: user.role,
      dataScope: roleRow?.dataScope || 'INSTITUTION',
      portalName: meta.portalName,
      defaultRoute: meta.defaultRoute,
      widgets: meta.widgets,
      confidentialStudentAccess: meta.confidentialStudentAccess,
      unrestrictedRoleSwitchingEnabled: false,
      permissions: roleRow?.permissions.map((p) => p.permission.code) || [],
    };
  }

  async createCustomRole(user: any, dto: { name: string; description?: string; dataScope?: string; permissionCodes: string[] }) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const code = `CUSTOM_${user.tenantId.slice(0, 6).toUpperCase()}_${dto.name.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
    const perms = await this.prisma.permission.findMany({
      where: { code: { in: dto.permissionCodes || [] } },
    });

    const role = await this.prisma.role.create({
      data: {
        tenantId: user.tenantId,
        code,
        name: dto.name,
        category: 'CUSTOM',
        dataScope: dto.dataScope || 'INSTITUTION',
        description: dto.description,
        isSystem: false,
        permissions: { create: perms.map((p) => ({ permissionId: p.id })) },
      },
      include: { permissions: { include: { permission: true } } },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: user.tenantId,
        userId: user.id,
        action: 'CUSTOM_ROLE_CREATED',
        entity: 'Role',
        entityId: role.id,
        details: JSON.stringify({ code, permissionsCount: perms.length }),
      },
    });

    return { success: true, data: role };
  }

  async listAuditLogs(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.auditLog.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { timestamp: 'desc' },
      take: 100,
    });
  }
}
