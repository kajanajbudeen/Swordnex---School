/**
 * SwordNex EduOS – Shared Types & Domain Models
 * Copyright (c) SwordNex Technologies Private Limited
 */

export enum UserRole {
  // Platform Level
  SUPER_ADMIN = 'SUPER_ADMIN',
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  SUPPORT_ADMIN = 'SUPPORT_ADMIN',

  // Institution Leadership
  INSTITUTION_OWNER = 'INSTITUTION_OWNER',
  INSTITUTION_ADMIN = 'INSTITUTION_ADMIN',
  SCHOOL_MANAGEMENT = 'SCHOOL_MANAGEMENT',
  PRINCIPAL = 'PRINCIPAL',
  VICE_PRINCIPAL = 'VICE_PRINCIPAL',
  HOD = 'HOD',

  // Academic Roles
  TEACHER = 'TEACHER',
  CLASS_TEACHER = 'CLASS_TEACHER',
  SUBJECT_TEACHER = 'SUBJECT_TEACHER',
  EXAM_CONTROLLER = 'EXAM_CONTROLLER',
  LIBRARIAN = 'LIBRARIAN',
  TRANSPORT_MANAGER = 'TRANSPORT_MANAGER',
  HOSTEL_WARDEN = 'HOSTEL_WARDEN',
  LAB_ASSISTANT = 'LAB_ASSISTANT',

  // Students & Parents
  STUDENT = 'STUDENT',
  PARENT = 'PARENT',

  // Finance & Admin
  ACCOUNTANT = 'ACCOUNTANT',
  HR_MANAGER = 'HR_MANAGER',
  RECEPTIONIST = 'RECEPTIONIST',
  ADMISSION_OFFICER = 'ADMISSION_OFFICER',
  PLACEMENT_OFFICER = 'PLACEMENT_OFFICER',

  // Custom Dynamic Role
  CUSTOM_ROLE = 'CUSTOM_ROLE',
}

export enum DataScope {
  OWN = 'OWN',
  ASSIGNED = 'ASSIGNED',
  CLASS = 'CLASS',
  DEPARTMENT = 'DEPARTMENT',
  BRANCH = 'BRANCH',
  INSTITUTION = 'INSTITUTION',
  PLATFORM = 'PLATFORM',
}

export enum RoleCategory {
  PLATFORM = 'PLATFORM',
  INSTITUTION = 'INSTITUTION',
  ACADEMIC = 'ACADEMIC',
  STUDENT_PARENT = 'STUDENT_PARENT',
  FINANCE_ADMIN = 'FINANCE_ADMIN',
  CUSTOM = 'CUSTOM',
}

export enum InstitutionType {
  PRIMARY_SCHOOL = 'PRIMARY_SCHOOL',
  HIGHER_SECONDARY_SCHOOL = 'HIGHER_SECONDARY_SCHOOL',
  MATRICULATION_SCHOOL = 'MATRICULATION_SCHOOL',
  CBSE_SCHOOL = 'CBSE_SCHOOL',
  ICSE_SCHOOL = 'ICSE_SCHOOL',
  STATE_BOARD_SCHOOL = 'STATE_BOARD_SCHOOL',
  ARTS_SCIENCE_COLLEGE = 'ARTS_SCIENCE_COLLEGE',
  ENGINEERING_COLLEGE = 'ENGINEERING_COLLEGE',
  POLYTECHNIC_COLLEGE = 'POLYTECHNIC_COLLEGE',
  UNIVERSITY = 'UNIVERSITY',
  COACHING_CENTRE = 'COACHING_CENTRE',
  MULTI_CAMPUS_GROUP = 'MULTI_CAMPUS_GROUP',
}

export enum InstitutionCategory {
  SCHOOL = 'SCHOOL',
  COLLEGE = 'COLLEGE',
}

export enum BoardType {
  CBSE = 'CBSE',
  ICSE = 'ICSE',
  STATE_BOARD = 'STATE_BOARD',
  MATRICULATION = 'MATRICULATION',
  IB = 'IB',
  CAMBRIDGE = 'CAMBRIDGE',
  COLLEGE_AUTONOMOUS = 'COLLEGE_AUTONOMOUS',
  COLLEGE_AFFILIATED = 'COLLEGE_AFFILIATED',
}

export interface AuthUser {
  id: string;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  effectiveRole: UserRole;
  tenantId: string;
  institutionId?: string;
  campusId?: string;
  isSuperAdmin: boolean;
  permissions: string[];
  dataScope: DataScope;
  isSimulated?: boolean;
  simulationSessionId?: string;
  originalUser?: {
    id: string;
    email: string;
    role: UserRole;
  };
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  timestamp: string;
}
