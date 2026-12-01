/**
 * SwordNex EduOS – Educational Standards & System Configurations
 * Copyright (c) SwordNex Technologies Private Limited
 */

export * from '@swordnex/permissions';

export interface GradeDefinition {
  grade: string;
  gradePoint: number;
  minPercentage: number;
  maxPercentage: number;
  description: string;
}

export const CBSE_9_POINT_GRADING: GradeDefinition[] = [
  { grade: 'A1', gradePoint: 10.0, minPercentage: 91, maxPercentage: 100, description: 'Outstanding' },
  { grade: 'A2', gradePoint: 9.0, minPercentage: 81, maxPercentage: 90, description: 'Excellent' },
  { grade: 'B1', gradePoint: 8.0, minPercentage: 71, maxPercentage: 80, description: 'Very Good' },
  { grade: 'B2', gradePoint: 7.0, minPercentage: 61, maxPercentage: 70, description: 'Good' },
  { grade: 'C1', gradePoint: 6.0, minPercentage: 51, maxPercentage: 60, description: 'Above Average' },
  { grade: 'C2', gradePoint: 5.0, minPercentage: 41, maxPercentage: 50, description: 'Average' },
  { grade: 'D',  gradePoint: 4.0, minPercentage: 33, maxPercentage: 40, description: 'Pass' },
  { grade: 'E1', gradePoint: 0.0, minPercentage: 21, maxPercentage: 32, description: 'Needs Improvement / Compartment' },
  { grade: 'E2', gradePoint: 0.0, minPercentage: 0,  maxPercentage: 20, description: 'Needs Improvement / Fail' },
];

export const UGC_10_POINT_GRADING: GradeDefinition[] = [
  { grade: 'O',  gradePoint: 10.0, minPercentage: 90, maxPercentage: 100, description: 'Outstanding' },
  { grade: 'A+', gradePoint: 9.0,  minPercentage: 80, maxPercentage: 89.9, description: 'Excellent' },
  { grade: 'A',  gradePoint: 8.0,  minPercentage: 70, maxPercentage: 79.9, description: 'Very Good' },
  { grade: 'B+', gradePoint: 7.0,  minPercentage: 60, maxPercentage: 69.9, description: 'Good' },
  { grade: 'B',  gradePoint: 6.0,  minPercentage: 55, maxPercentage: 59.9, description: 'Above Average' },
  { grade: 'C',  gradePoint: 5.0,  minPercentage: 50, maxPercentage: 54.9, description: 'Average' },
  { grade: 'P',  gradePoint: 4.0,  minPercentage: 40, maxPercentage: 49.9, description: 'Pass' },
  { grade: 'F',  gradePoint: 0.0,  minPercentage: 0,  maxPercentage: 39.9, description: 'Fail / Re-appear' },
];

export function calculateGrade(percentage: number, isCollege: boolean = false): GradeDefinition {
  const scale = isCollege ? UGC_10_POINT_GRADING : CBSE_9_POINT_GRADING;
  const match = scale.find(s => percentage >= s.minPercentage && percentage <= s.maxPercentage);
  return match || scale[scale.length - 1];
}
