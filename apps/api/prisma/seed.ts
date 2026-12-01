import 'dotenv/config';
import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { MASTER_PERMISSIONS } from '@swordnex/permissions';
import { CBSE_9_POINT_GRADING, UGC_10_POINT_GRADING } from '@swordnex/configuration';
import { DataScope, RoleCategory } from '@swordnex/shared-types';

const prisma = new PrismaClient();

const SYSTEM_ROLES = [
  { code: 'SUPER_ADMIN', name: 'Super Admin', category: RoleCategory.PLATFORM, dataScope: DataScope.PLATFORM, description: 'Global SwordNex platform governance and control center' },
  { code: 'PLATFORM_ADMIN', name: 'Platform Admin', category: RoleCategory.PLATFORM, dataScope: DataScope.PLATFORM, description: 'Managed institutions operations' },
  { code: 'SUPPORT_ADMIN', name: 'Support Admin', category: RoleCategory.PLATFORM, dataScope: DataScope.PLATFORM, description: 'Support ticket triage with strict student-dossier privacy boundary' },
  { code: 'INSTITUTION_OWNER', name: 'Institution Owner', category: RoleCategory.INSTITUTION, dataScope: DataScope.INSTITUTION, description: 'Campus legal trustee and ledger oversight' },
  { code: 'INSTITUTION_ADMIN', name: 'Institution Admin', category: RoleCategory.INSTITUTION, dataScope: DataScope.INSTITUTION, description: 'Institution master administrator' },
  { code: 'TENANT_ADMIN', name: 'Tenant Admin', category: RoleCategory.INSTITUTION, dataScope: DataScope.INSTITUTION, description: 'Multi-branch tenant administrator' },
  { code: 'SCHOOL_MANAGEMENT', name: 'School Management', category: RoleCategory.INSTITUTION, dataScope: DataScope.INSTITUTION, description: 'Executive board oversight' },
  { code: 'CAMPUS_PRINCIPAL', name: 'Campus Principal', category: RoleCategory.INSTITUTION, dataScope: DataScope.BRANCH, description: 'Branch principal authority' },
  { code: 'PRINCIPAL', name: 'Principal', category: RoleCategory.INSTITUTION, dataScope: DataScope.INSTITUTION, description: 'Head of school / academic authority' },
  { code: 'VICE_PRINCIPAL', name: 'Vice Principal', category: RoleCategory.INSTITUTION, dataScope: DataScope.INSTITUTION, description: 'Academic quality & discipline' },
  { code: 'DEAN', name: 'University Dean', category: RoleCategory.INSTITUTION, dataScope: DataScope.DEPARTMENT, description: 'Faculty dean for college & university programs' },
  { code: 'HOD', name: 'Department Head', category: RoleCategory.INSTITUTION, dataScope: DataScope.DEPARTMENT, description: 'Department workload & syllabus approval' },
  { code: 'TEACHER', name: 'Teacher / Faculty', category: RoleCategory.ACADEMIC, dataScope: DataScope.ASSIGNED, description: 'Assigned classes, attendance, marks, homework' },
  { code: 'FACULTY', name: 'Higher-Ed Faculty', category: RoleCategory.ACADEMIC, dataScope: DataScope.ASSIGNED, description: 'College courses, research & evaluation' },
  { code: 'CLASS_TEACHER', name: 'Class Teacher', category: RoleCategory.ACADEMIC, dataScope: DataScope.CLASS, description: 'Class roster & parent coordination' },
  { code: 'SUBJECT_TEACHER', name: 'Subject Teacher', category: RoleCategory.ACADEMIC, dataScope: DataScope.ASSIGNED, description: 'Subject curriculum delivery' },
  { code: 'EXAM_CONTROLLER', name: 'Exam Controller', category: RoleCategory.ACADEMIC, dataScope: DataScope.INSTITUTION, description: 'Exam schedules, hall tickets & result publishing' },
  { code: 'LIBRARIAN', name: 'Librarian', category: RoleCategory.ACADEMIC, dataScope: DataScope.INSTITUTION, description: 'Book cataloging & circulation' },
  { code: 'TRANSPORT_MANAGER', name: 'Transport Manager', category: RoleCategory.ACADEMIC, dataScope: DataScope.INSTITUTION, description: 'Fleet routes & GPS telemetry' },
  { code: 'HOSTEL_WARDEN', name: 'Hostel Warden', category: RoleCategory.ACADEMIC, dataScope: DataScope.INSTITUTION, description: 'Dormitory beds & gate passes' },
  { code: 'LAB_ASSISTANT', name: 'Lab Assistant', category: RoleCategory.ACADEMIC, dataScope: DataScope.DEPARTMENT, description: 'Laboratory inventory & safety logs' },
  { code: 'STAFF', name: 'General Staff', category: RoleCategory.FINANCE_ADMIN, dataScope: DataScope.OWN, description: 'General institutional staff portal' },
  { code: 'STUDENT', name: 'Student', category: RoleCategory.STUDENT_PARENT, dataScope: DataScope.OWN, description: 'Personal academics, LMS & fee receipts' },
  { code: 'PARENT', name: 'Parent / Guardian', category: RoleCategory.STUDENT_PARENT, dataScope: DataScope.OWN, description: 'Ward progress, attendance & payments' },
  { code: 'ALUMNI', name: 'Alumni Member', category: RoleCategory.STUDENT_PARENT, dataScope: DataScope.OWN, description: 'Alumni directory & events portal' },
  { code: 'ACCOUNTANT', name: 'Accountant', category: RoleCategory.FINANCE_ADMIN, dataScope: DataScope.INSTITUTION, description: 'Fee ledger, GL vouchers & reconciliation' },
  { code: 'HR_MANAGER', name: 'HR Manager', category: RoleCategory.FINANCE_ADMIN, dataScope: DataScope.INSTITUTION, description: 'Staff directory, attendance & payroll' },
  { code: 'RECEPTIONIST', name: 'Receptionist', category: RoleCategory.FINANCE_ADMIN, dataScope: DataScope.BRANCH, description: 'Visitor passes & inquiries' },
  { code: 'ADMISSION_OFFICER', name: 'Admission Officer', category: RoleCategory.FINANCE_ADMIN, dataScope: DataScope.INSTITUTION, description: 'Admissions CRM pipeline' },
  { code: 'PLACEMENT_OFFICER', name: 'Placement Officer', category: RoleCategory.FINANCE_ADMIN, dataScope: DataScope.INSTITUTION, description: 'Campus placement drives' },
  { code: 'CUSTOM_ROLE', name: 'Custom Dynamic Role', category: RoleCategory.CUSTOM, dataScope: DataScope.INSTITUTION, description: 'Configurable institution role' },
];

const ROLE_PERMISSION_MATRIX: Record<string, string[] | '*'> = {
  SUPER_ADMIN: '*',
  INSTITUTION_ADMIN: '*',
  TENANT_ADMIN: '*',
  INSTITUTION_OWNER: ['students.student.view', 'attendance.record.view', 'academics.class.view', 'exams.exam.view', 'fees.fee.view', 'fees.fee.discount', 'fees.fee.export', 'staff.staff.view', 'reports.academic.view', 'reports.financial.view', 'reports.compliance.export', 'settings.institution.view', 'subscriptions.plan.view', 'subscriptions.plan.manage'],
  PLATFORM_ADMIN: ['settings.institution.view', 'subscriptions.plan.view', 'reports.academic.view', 'reports.compliance.export'],
  SUPPORT_ADMIN: ['settings.institution.view'], // Explicit privacy boundary: zero confidential student/finance access
  SCHOOL_MANAGEMENT: ['students.student.view', 'attendance.record.view', 'academics.class.view', 'exams.exam.view', 'fees.fee.view', 'staff.staff.view', 'reports.academic.view', 'reports.financial.view'],
  PRINCIPAL: ['students.student.view', 'students.student.create', 'students.student.edit', 'attendance.record.view', 'attendance.record.approve', 'academics.class.view', 'academics.class.create', 'academics.timetable.manage', 'exams.exam.view', 'exams.exam.approve', 'exams.exam.publish', 'staff.staff.view', 'reports.academic.view', 'reports.compliance.export', 'ai.assistant.use'],
  CAMPUS_PRINCIPAL: ['students.student.view', 'students.student.create', 'students.student.edit', 'attendance.record.view', 'attendance.record.approve', 'academics.class.view', 'academics.timetable.manage', 'exams.exam.view', 'exams.exam.approve', 'reports.academic.view', 'ai.assistant.use'],
  VICE_PRINCIPAL: ['students.student.view', 'attendance.record.view', 'academics.class.view', 'academics.timetable.manage', 'exams.exam.view', 'reports.academic.view', 'ai.assistant.use'],
  DEAN: ['students.student.view', 'academics.class.view', 'academics.timetable.manage', 'exams.exam.view', 'exams.exam.approve', 'reports.academic.view', 'ai.assistant.use'],
  HOD: ['students.student.view', 'attendance.record.view', 'academics.class.view', 'academics.timetable.manage', 'exams.exam.view', 'exams.exam.evaluate', 'reports.academic.view', 'ai.assistant.use'],
  TEACHER: ['students.student.view', 'attendance.record.view', 'attendance.record.create', 'academics.class.view', 'exams.exam.view', 'exams.exam.evaluate', 'ai.assistant.use'],
  FACULTY: ['students.student.view', 'attendance.record.view', 'attendance.record.create', 'academics.class.view', 'exams.exam.view', 'exams.exam.evaluate', 'ai.assistant.use'],
  CLASS_TEACHER: ['students.student.view', 'students.student.edit', 'attendance.record.view', 'attendance.record.create', 'attendance.record.edit', 'academics.class.view', 'exams.exam.view', 'exams.exam.evaluate', 'ai.assistant.use'],
  SUBJECT_TEACHER: ['students.student.view', 'attendance.record.view', 'attendance.record.create', 'academics.class.view', 'exams.exam.view', 'exams.exam.evaluate', 'ai.assistant.use'],
  EXAM_CONTROLLER: ['academics.class.view', 'exams.exam.view', 'exams.exam.create', 'exams.exam.edit', 'exams.exam.evaluate', 'exams.exam.approve', 'exams.exam.publish', 'reports.academic.view'],
  LIBRARIAN: ['library.book.view', 'library.book.manage'],
  TRANSPORT_MANAGER: ['transport.route.view', 'transport.route.manage'],
  HOSTEL_WARDEN: ['hostel.room.view', 'hostel.room.manage'],
  LAB_ASSISTANT: ['academics.class.view'],
  STAFF: ['attendance.record.view'],
  STUDENT: ['attendance.record.view', 'academics.class.view', 'exams.exam.view', 'fees.fee.view', 'library.book.view', 'transport.route.view', 'placement.drive.view', 'ai.assistant.use'],
  PARENT: ['students.student.view', 'attendance.record.view', 'exams.exam.view', 'fees.fee.view', 'fees.fee.collect', 'transport.route.view'],
  ALUMNI: ['placement.drive.view'],
  ACCOUNTANT: ['fees.fee.view', 'fees.fee.create', 'fees.fee.collect', 'fees.fee.discount', 'fees.fee.export', 'reports.financial.view'],
  HR_MANAGER: ['staff.staff.view', 'staff.staff.create', 'staff.staff.edit', 'staff.payroll.process', 'attendance.record.view'],
  RECEPTIONIST: ['students.student.view', 'students.student.create'],
  ADMISSION_OFFICER: ['students.student.view', 'students.student.create', 'students.student.edit', 'students.student.export'],
  PLACEMENT_OFFICER: ['placement.drive.view', 'placement.drive.manage', 'students.student.view'],
  CUSTOM_ROLE: ['reports.academic.view'],
};

async function main() {
  console.log('--- SwordNex EduOS v2.0 Production-Safe Seed ---');

  const adminEmail = process.env.SUPER_ADMIN_EMAIL;
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.includes('CHANGE_ME')) {
    throw new Error(
      'SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be provided via environment variables. Automatic hardcoded or demo credentials are disabled.',
    );
  }

  // 1. Seed 54 Master Permissions
  for (const perm of MASTER_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: {
        module: perm.module,
        resource: perm.resource,
        action: perm.action,
        name: perm.name,
        description: perm.description,
      },
      create: {
        code: perm.code,
        module: perm.module,
        resource: perm.resource,
        action: perm.action,
        name: perm.name,
        description: perm.description,
      },
    });
  }
  console.log(`Synced ${MASTER_PERMISSIONS.length} master permissions.`);

  // 2. Seed 25 System Roles
  const allPerms = await prisma.permission.findMany();
  for (const roleDef of SYSTEM_ROLES) {
    const existing = await prisma.role.findFirst({
      where: { OR: [{ code: roleDef.code }, { name: roleDef.name }] },
    });

    const role = existing
      ? await prisma.role.update({
          where: { id: existing.id },
          data: {
            code: roleDef.code,
            name: roleDef.name,
            category: roleDef.category,
            dataScope: roleDef.dataScope,
            description: roleDef.description,
            isSystem: true,
          },
        })
      : await prisma.role.create({
          data: {
            code: roleDef.code,
            name: roleDef.name,
            category: roleDef.category,
            dataScope: roleDef.dataScope,
            description: roleDef.description,
            isSystem: true,
          },
        });

    const matrix = ROLE_PERMISSION_MATRIX[roleDef.code];
    const targetPerms = matrix === '*' ? allPerms : allPerms.filter((p) => Array.isArray(matrix) && matrix.includes(p.code));
    for (const p of targetPerms) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } },
        update: {},
        create: { roleId: role.id, permissionId: p.id },
      });
    }
  }
  console.log(`Synced ${SYSTEM_ROLES.length} system roles.`);

  // 3. Seed SaaS Subscription Plans
  const plans = [
    {
      code: 'STARTER',
      name: 'Starter Campus',
      monthlyPrice: 4999,
      annualPrice: 49990,
      maxStudents: 500,
      maxStaff: 50,
      maxCampuses: 1,
      aiCredits: 1000,
      featuresJson: ['SIS', 'ATTENDANCE', 'FEES', 'COMMUNICATION', 'PUBLIC_PORTAL'],
    },
    {
      code: 'GROWTH',
      name: 'Growth Institution',
      monthlyPrice: 12999,
      annualPrice: 129990,
      maxStudents: 2500,
      maxStaff: 250,
      maxCampuses: 3,
      aiCredits: 5000,
      featuresJson: ['SIS', 'ATTENDANCE', 'FEES', 'EXAMS', 'LMS', 'TRANSPORT', 'LIBRARY', 'ACCOUNTING', 'HR_PAYROLL'],
    },
    {
      code: 'ENTERPRISE',
      name: 'Enterprise University / Group',
      monthlyPrice: 29999,
      annualPrice: 299990,
      maxStudents: 25000,
      maxStaff: 2500,
      maxCampuses: 25,
      aiCredits: 25000,
      featuresJson: ['ALL_28_MODULES', 'WHITE_LABEL', 'CUSTOM_DOMAIN', 'AI_STUDIO', 'COMPLIANCE_CENTER'],
    },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: plan,
      create: plan,
    });
  }
  console.log(`Synced ${plans.length} SaaS subscription plans.`);

  // 4. Provision / Rotate Single Initial Super Admin (NO demo accounts auto-created)
  const passwordHash = await argon2.hash(adminPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const superAdmin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      emailVerified: true,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: adminEmail,
      passwordHash,
      firstName: process.env.SUPER_ADMIN_FIRST_NAME || 'SwordNex',
      lastName: process.env.SUPER_ADMIN_LAST_NAME || 'SuperAdmin',
      role: UserRole.SUPER_ADMIN,
      emailVerified: true,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });
  console.log(`Initial Super Admin verified: ${superAdmin.email}`);

  // 5. Seed Configurable Grading & Chart of Accounts / Payroll Rules for Existing Institution (if present)
  const existingInstitution = await prisma.institution.findFirst();
  if (existingInstitution) {
    const existingScale = await prisma.gradingScale.findFirst({ where: { institutionId: existingInstitution.id } });
    if (!existingScale) {
      await prisma.gradingScale.createMany({
        data: [
          {
            tenantId: existingInstitution.tenantId,
            institutionId: existingInstitution.id,
            name: 'CBSE 9-Point Grading',
            boardOrBody: 'CBSE',
            isDefault: true,
            rules: CBSE_9_POINT_GRADING as any,
          },
          {
            tenantId: existingInstitution.tenantId,
            institutionId: existingInstitution.id,
            name: 'UGC 10-Point CBCS Grading',
            boardOrBody: 'UGC_CBCS',
            isDefault: false,
            rules: UGC_10_POINT_GRADING as any,
          },
        ],
      });
    }

    const existingCoa = await prisma.chartOfAccount.findFirst({ where: { institutionId: existingInstitution.id } });
    if (!existingCoa) {
      await prisma.chartOfAccount.createMany({
        data: [
          { tenantId: existingInstitution.tenantId, institutionId: existingInstitution.id, accountCode: '1001', accountName: 'Cash & Bank Clearing Account', accountType: 'ASSET' },
          { tenantId: existingInstitution.tenantId, institutionId: existingInstitution.id, accountCode: '1002', accountName: 'Payment Gateway Receivable', accountType: 'ASSET' },
          { tenantId: existingInstitution.tenantId, institutionId: existingInstitution.id, accountCode: '2001', accountName: 'Refunds & Statutory Payables', accountType: 'LIABILITY' },
          { tenantId: existingInstitution.tenantId, institutionId: existingInstitution.id, accountCode: '3001', accountName: 'Institutional Capital Fund', accountType: 'EQUITY' },
          { tenantId: existingInstitution.tenantId, institutionId: existingInstitution.id, accountCode: '4001', accountName: 'Tuition & Academic Fee Revenue', accountType: 'REVENUE' },
          { tenantId: existingInstitution.tenantId, institutionId: existingInstitution.id, accountCode: '5001', accountName: 'Gateway Charges & Expense', accountType: 'EXPENSE' },
          { tenantId: existingInstitution.tenantId, institutionId: existingInstitution.id, accountCode: '5002', accountName: 'Staff Payroll & Statutory Expense', accountType: 'EXPENSE' },
        ],
      });
    }

    const existingPayrollRule = await prisma.payrollRule.findFirst({ where: { institutionId: existingInstitution.id } });
    if (!existingPayrollRule) {
      await prisma.payrollRule.create({
        data: {
          tenantId: existingInstitution.tenantId,
          institutionId: existingInstitution.id,
          name: 'Tamil Nadu Educational Institution Standard (Configurable)',
          jurisdiction: 'IN-TN',
          effectiveFrom: new Date('2026-04-01'),
          eligibilityCriteria: { minBaseSalary: 0, maxBaseSalary: 1000000, employmentTypes: ['FULL_TIME'] },
          components: [
            { code: 'HRA', type: 'ALLOWANCE', calcType: 'PERCENT_OF_BASIC', value: 20, taxable: true },
            { code: 'DA', type: 'ALLOWANCE', calcType: 'PERCENT_OF_BASIC', value: 10, taxable: true },
            { code: 'EPF_EMP', type: 'DEDUCTION', calcType: 'PERCENT_OF_BASIC', value: 12, capAmount: 1800, minEligibleBasic: 0 },
            { code: 'ESI_EMP', type: 'DEDUCTION', calcType: 'PERCENT_OF_GROSS', value: 0.75, maxEligibleGross: 21000 },
            { code: 'PT_TN', type: 'DEDUCTION', calcType: 'SLAB', jurisdiction: 'IN-TN', value: 208.33, minEligibleGross: 12500 },
          ],
          isActive: true,
        },
      });
    }
  }

  console.log('--- Seed Finished Cleanly ---');
}

main()
  .catch((e) => {
    console.error('Seed Error:', e.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
