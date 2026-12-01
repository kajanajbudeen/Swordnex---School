import { createRequire } from 'module';
const require = createRequire('E:/school/apps/api/package.json');
const { PrismaClient } = require('@prisma/client');
import fs from 'fs';

const prisma = new PrismaClient();

async function main() {
  const [tenants, institutions, users, students, staff] = await Promise.all([
    prisma.tenant.findMany({ select: { id: true, slug: true, name: true, status: true } }),
    prisma.institution.findMany({ select: { id: true, code: true, name: true, verificationStatus: true } }),
    prisma.user.findMany({ select: { id: true, email: true, role: true, status: true, mfaEnabled: true } }),
    prisma.student.findMany({ select: { id: true, admissionNo: true, firstName: true, lastName: true } }),
    prisma.staff.findMany({ select: { id: true, employeeId: true, email: true } }),
  ]);

  const backupExists = fs.existsSync('E:/school/backups/swordnex_eduos_v2_v4_baseline.dump');
  const backupSize = backupExists ? fs.statSync('E:/school/backups/swordnex_eduos_v2_v4_baseline.dump').size : 0;

  console.log(JSON.stringify({
    backup: { file: 'E:/school/backups/swordnex_eduos_v2_v4_baseline.dump', exists: backupExists, sizeBytes: backupSize },
    counts: { tenants: tenants.length, institutions: institutions.length, users: users.length, students: students.length, staff: staff.length },
    tenants,
    institutions,
    users,
    students,
    staff,
  }, null, 2));
}

main().finally(() => prisma.$disconnect());
