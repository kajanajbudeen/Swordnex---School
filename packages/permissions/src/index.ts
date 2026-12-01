/**
 * SwordNex EduOS – 55 Master Permissions Definition
 * Copyright (c) SwordNex Technologies Private Limited
 */

export interface PermissionDefinition {
  code: string;
  module: string;
  resource: string;
  action: string;
  name: string;
  description: string;
}

export const PERMISSION_MODULES = [
  'students',
  'attendance',
  'academics',
  'exams',
  'fees',
  'staff',
  'reports',
  'settings',
  'users',
  'roles',
  'subscriptions',
  'ai',
  'transport',
  'library',
  'hostel',
  'placement',
] as const;

export const MASTER_PERMISSIONS: PermissionDefinition[] = [
  // Students Module
  { code: 'students.student.view', module: 'students', resource: 'student', action: 'view', name: 'View Student Profiles', description: 'View student directory and academic dossiers' },
  { code: 'students.student.create', module: 'students', resource: 'student', action: 'create', name: 'Register New Student', description: 'Enroll and onboard students' },
  { code: 'students.student.edit', module: 'students', resource: 'student', action: 'edit', name: 'Edit Student Profile', description: 'Update student demographics and allocations' },
  { code: 'students.student.delete', module: 'students', resource: 'student', action: 'delete', name: 'Delete Student', description: 'Withdraw or soft delete student records' },
  { code: 'students.student.export', module: 'students', resource: 'student', action: 'export', name: 'Export Student Records', description: 'Download CSV / Excel student lists' },
  { code: 'students.student.import', module: 'students', resource: 'student', action: 'import', name: 'Import Student Data', description: 'Bulk import student spreadsheets' },

  // Attendance Module
  { code: 'attendance.record.view', module: 'attendance', resource: 'record', action: 'view', name: 'View Attendance Records', description: 'Inspect daily and period attendance logs' },
  { code: 'attendance.record.create', module: 'attendance', resource: 'record', action: 'create', name: 'Mark Daily Attendance', description: 'Take student and class attendance' },
  { code: 'attendance.record.edit', module: 'attendance', resource: 'record', action: 'edit', name: 'Edit Attendance', description: 'Correct previously submitted attendance' },
  { code: 'attendance.record.approve', module: 'attendance', resource: 'record', action: 'approve', name: 'Approve Attendance Corrections', description: 'Approve leave and on-duty requests' },
  { code: 'attendance.record.export', module: 'attendance', resource: 'record', action: 'export', name: 'Export Attendance Reports', description: 'Download monthly attendance statistics' },

  // Academics Module
  { code: 'academics.class.view', module: 'academics', resource: 'class', action: 'view', name: 'View Classes & Sections', description: 'Browse curriculum and grade rosters' },
  { code: 'academics.class.create', module: 'academics', resource: 'class', action: 'create', name: 'Create Class & Section', description: 'Configure academic years and classes' },
  { code: 'academics.class.edit', module: 'academics', resource: 'class', action: 'edit', name: 'Edit Class Structure', description: 'Modify class teachers and section capacities' },
  { code: 'academics.class.delete', module: 'academics', resource: 'class', action: 'delete', name: 'Delete Class Structure', description: 'Remove academic classes and batches' },
  { code: 'academics.timetable.manage', module: 'academics', resource: 'timetable', action: 'manage', name: 'Manage Class Timetable', description: 'Allocate periods and substitute teachers' },

  // Examinations Module
  { code: 'exams.exam.view', module: 'exams', resource: 'exam', action: 'view', name: 'View Examination Schedules', description: 'Inspect timetables and hall tickets' },
  { code: 'exams.exam.create', module: 'exams', resource: 'exam', action: 'create', name: 'Create Examination', description: 'Schedule terms, midterms and quizzes' },
  { code: 'exams.exam.edit', module: 'exams', resource: 'exam', action: 'edit', name: 'Edit Exam Parameters', description: 'Change timings, rooms and question papers' },
  { code: 'exams.exam.evaluate', module: 'exams', resource: 'exam', action: 'evaluate', name: 'Enter Exam Marks', description: 'Submit student marks and grades' },
  { code: 'exams.exam.approve', module: 'exams', resource: 'exam', action: 'approve', name: 'Approve & Moderate Marks', description: 'Principal / HOD mark moderation' },
  { code: 'exams.exam.publish', module: 'exams', resource: 'exam', action: 'publish', name: 'Publish Scorecards', description: 'Make results visible to parents & students' },

  // Fees Module
  { code: 'fees.fee.view', module: 'fees', resource: 'fee', action: 'view', name: 'View Fee Schedules & Dues', description: 'Browse student dues and invoice ledger' },
  { code: 'fees.fee.create', module: 'fees', resource: 'fee', action: 'create', name: 'Configure Fee Structures', description: 'Define term, tuition and transport fees' },
  { code: 'fees.fee.collect', module: 'fees', resource: 'fee', action: 'collect', name: 'Collect & Record Payments', description: 'Issue tax receipts and process transactions' },
  { code: 'fees.fee.discount', module: 'fees', resource: 'fee', action: 'discount', name: 'Authorize Concessions', description: 'Apply merit or sibling scholarships' },
  { code: 'fees.fee.export', module: 'fees', resource: 'fee', action: 'export', name: 'Export Financial Reports', description: 'Export collection ledgers to Excel / Tally' },

  // Staff & HR
  { code: 'staff.staff.view', module: 'staff', resource: 'staff', action: 'view', name: 'View Staff Directory', description: 'Browse employee list and designations' },
  { code: 'staff.staff.create', module: 'staff', resource: 'staff', action: 'create', name: 'Create Staff Profile', description: 'Onboard faculty and administrative personnel' },
  { code: 'staff.staff.edit', module: 'staff', resource: 'staff', action: 'edit', name: 'Edit Staff Profile', description: 'Update qualifications and salaries' },
  { code: 'staff.staff.delete', module: 'staff', resource: 'staff', action: 'delete', name: 'Terminate Staff Account', description: 'Deactivate employee access' },
  { code: 'staff.payroll.process', module: 'staff', resource: 'payroll', action: 'manage', name: 'Process Staff Payroll', description: 'Generate monthly salary vouchers' },

  // Advanced Operations
  { code: 'transport.route.view', module: 'transport', resource: 'route', action: 'view', name: 'View Bus Routes & Live GPS', description: 'Track fleet and route assignments' },
  { code: 'transport.route.manage', module: 'transport', resource: 'route', action: 'manage', name: 'Manage Transport Fleet', description: 'Add buses, drivers and waypoints' },
  { code: 'library.book.view', module: 'library', resource: 'book', action: 'view', name: 'Search Library Books', description: 'Browse book catalog and circulation status' },
  { code: 'library.book.manage', module: 'library', resource: 'book', action: 'manage', name: 'Manage Library Circulation', description: 'Issue, return and fine processing' },
  { code: 'hostel.room.view', module: 'hostel', resource: 'room', action: 'view', name: 'View Hostel Allocations', description: 'Browse dorm blocks and bed occupancy' },
  { code: 'hostel.room.manage', module: 'hostel', resource: 'room', action: 'manage', name: 'Manage Hostel Beds', description: 'Allocate rooms and mess attendance' },
  { code: 'placement.drive.view', module: 'placement', resource: 'drive', action: 'view', name: 'View Placement Drives', description: 'Browse campus recruitment drives' },
  { code: 'placement.drive.manage', module: 'placement', resource: 'drive', action: 'manage', name: 'Manage Placement Drives', description: 'Corporate recruiter schedules and offers' },

  // AI & Reports
  { code: 'ai.assistant.use', module: 'ai', resource: 'assistant', action: 'use', name: 'Use SwordNex AI Studio', description: 'Generate lesson plans, questions & doubt solver' },
  { code: 'ai.assistant.configure', module: 'ai', resource: 'assistant', action: 'configure', name: 'Configure AI Prompts & Keys', description: 'Set temperature, system context & quotas' },
  { code: 'ai.usage.view', module: 'ai', resource: 'usage', action: 'view', name: 'View AI Token Usage', description: 'Monitor token expenditure and quotas' },
  { code: 'reports.academic.view', module: 'reports', resource: 'academic', action: 'view', name: 'View Academic Analytics', description: 'Grade trends and pass percentages' },
  { code: 'reports.financial.view', module: 'reports', resource: 'financial', action: 'view', name: 'View Financial Audits', description: 'Revenue vs expense dashboards' },
  { code: 'reports.compliance.export', module: 'reports', resource: 'compliance', action: 'export', name: 'Export Regulatory Data', description: 'UDISE+, AISHE, and NIRF export packages' },

  // Roles, Security & Settings
  { code: 'roles.role.view', module: 'roles', resource: 'role', action: 'view', name: 'View Role Catalog', description: 'Browse defined system & custom roles' },
  { code: 'roles.role.create', module: 'roles', resource: 'role', action: 'create', name: 'Create Custom Dynamic Roles', description: 'Assemble granular permissions' },
  { code: 'roles.role.edit', module: 'roles', resource: 'role', action: 'edit', name: 'Edit Role Permissions', description: 'Modify granted actions' },
  { code: 'roles.role.delete', module: 'roles', resource: 'role', action: 'delete', name: 'Delete Custom Role', description: 'Remove custom role definitions' },
  { code: 'settings.institution.view', module: 'settings', resource: 'institution', action: 'view', name: 'View Institution Settings', description: 'Campus profiles and preferences' },
  { code: 'settings.institution.edit', module: 'settings', resource: 'institution', action: 'edit', name: 'Edit Institution Details', description: 'Update logo, address and affiliation' },
  { code: 'settings.security.manage', module: 'settings', resource: 'security', action: 'manage', name: 'Manage Platform Security', description: 'IP restrictions, session limits, 2FA' },
  { code: 'subscriptions.plan.view', module: 'subscriptions', resource: 'plan', action: 'view', name: 'View SaaS Subscription Plan', description: 'Check tier features and limits' },
  { code: 'subscriptions.plan.manage', module: 'subscriptions', resource: 'plan', action: 'manage', name: 'Manage Subscription Tier', description: 'Upgrade or renew EduOS platform license' },
];
