import fs from 'fs';
import { PrismaClient } from '../apps/api/node_modules/@prisma/client/index.js';

const envMap = {};
for (const l of fs.readFileSync('E:/school/.env', 'utf8').split(/\r?\n/)) {
  const i = l.indexOf('=');
  if (i > 0) envMap[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^["']|["']$/g, '');
}

const prisma = new PrismaClient({
  datasources: {
    db: { url: process.env.ADMIN_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/swordnex_eduos_v2?schema=public' },
  },
});

const DEMO_OR_TEST_SLUGS = /^(swordnex-demo|test-campus-.*|v4-academy-.*)$/i;

async function main() {
  const executeDelete = process.argv.includes('--confirm-delete-approved');
  const tenants = await prisma.tenant.findMany({ orderBy: { createdAt: 'asc' } });

  const targets = tenants.filter((t) => DEMO_OR_TEST_SLUGS.test(t.slug));
  const preserved = tenants.filter((t) => !DEMO_OR_TEST_SLUGS.test(t.slug));

  const impact = [];
  for (const t of targets) {
    const [institutions, users, students, staff, attendance, exams, fees, orders, invoices, journals, audits] = await Promise.all([
      prisma.institution.count({ where: { tenantId: t.id } }),
      prisma.user.count({ where: { tenantId: t.id, role: { not: 'SUPER_ADMIN' } } }),
      prisma.student.count({ where: { tenantId: t.id } }),
      prisma.staff.count({ where: { tenantId: t.id } }),
      prisma.attendanceRecord.count({ where: { tenantId: t.id } }),
      prisma.examResult.count({ where: { tenantId: t.id } }),
      prisma.feeTransaction.count({ where: { tenantId: t.id } }),
      prisma.paymentOrder.count({ where: { tenantId: t.id } }),
      prisma.saasInvoice.count({ where: { tenantId: t.id } }),
      prisma.journalEntry.count({ where: { tenantId: t.id } }),
      prisma.auditLog.count({ where: { tenantId: t.id } }),
    ]);
    impact.push({
      tenantId: t.id,
      slug: t.slug,
      name: t.name,
      status: t.status,
      dependentImpact: { institutions, users, students, staff, attendance, examResults: exams, feeTransactions: fees, paymentOrders: orders, saasInvoices: invoices, journalEntries: journals, auditLogs: audits },
    });
  }

  console.log(JSON.stringify({
    mode: executeDelete ? 'APPROVED_EXECUTION' : 'DRY_RUN_PREVIEW_ONLY_NO_RECORDS_DELETED',
    preservedGenuineTenants: preserved.map((p) => ({ id: p.id, slug: p.slug, name: p.name })),
    superAdminPreserved: 'superadmin@swordnex.com',
    demoAndTestTenantsIdentified: impact.length,
    deletionImpactPreview: impact,
  }, null, 2));

  if (!executeDelete) {
    console.log('\n[SAFETY STOP] No records were deleted. Pass --confirm-delete-approved ONLY after explicit administrative approval.');
    return;
  }

  for (const t of targets) {
    await prisma.user.deleteMany({ where: { tenantId: t.id, role: { not: 'SUPER_ADMIN' } } });
    await prisma.tenant.delete({ where: { id: t.id } });
    console.log(`[DELETED] Confirmed demo/test tenant: ${t.slug} (${t.id})`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
