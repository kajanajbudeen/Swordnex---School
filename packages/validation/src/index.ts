/**
 * SwordNex EduOS – Request & Domain Validation Schemas
 * Copyright (c) SwordNex Technologies Private Limited
 */

import { z } from 'zod';
import {
  UserRole,
  InstitutionType,
  BoardType,
} from '@swordnex/shared-types';

export const LoginSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  tenantSlug: z.string().optional(),
  rememberMe: z.boolean().optional(),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const RegisterInstitutionSchema = z.object({
  institutionName: z.string().min(3, 'Institution name must be at least 3 characters'),
  tenantSlug: z.string().min(3).regex(/^[a-z0-9-]+$/, 'Slug must be alphanumeric lowercase with dashes'),
  institutionType: z.nativeEnum(InstitutionType),
  boardType: z.nativeEnum(BoardType),
  contactEmail: z.string().email(),
  contactPhone: z.string().min(10).max(15),
  adminFirstName: z.string().min(2),
  adminLastName: z.string().min(2),
  adminPassword: z.string().min(8, 'Password must be at least 8 characters with numbers & symbols'),
  address: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  country: z.string().default('India'),
  pincode: z.string().min(6).max(10),
});
export type RegisterInstitutionInput = z.infer<typeof RegisterInstitutionSchema>;

export const CreateStudentSchema = z.object({
  admissionNumber: z.string().min(1, 'Admission number is required'),
  rollNumber: z.string().optional(),
  firstName: z.string().min(2),
  lastName: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be YYYY-MM-DD'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  classId: z.string().uuid(),
  sectionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid(),
  parentName: z.string().min(2),
  parentPhone: z.string().min(10),
  parentEmail: z.string().email().optional(),
  address: z.string().optional(),
});
export type CreateStudentInput = z.infer<typeof CreateStudentSchema>;

export const CreateFeeStructureSchema = z.object({
  name: z.string().min(3),
  category: z.string().default('TUITION'),
  academicYearId: z.string().uuid(),
  classId: z.string().uuid().optional(),
  amount: z.number().positive(),
  dueDate: z.string(),
  description: z.string().optional(),
});
export type CreateFeeStructureInput = z.infer<typeof CreateFeeStructureSchema>;

export const RecordPaymentSchema = z.object({
  feeStructureId: z.string().uuid(),
  studentId: z.string().uuid(),
  amountPaid: z.number().positive(),
  gateway: z.string().default('RAZORPAY'),
  transactionReference: z.string().optional(),
  remarks: z.string().optional(),
});
export type RecordPaymentInput = z.infer<typeof RecordPaymentSchema>;
