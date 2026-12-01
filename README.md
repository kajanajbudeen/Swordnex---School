# SwordNex EduOS
**AI-Powered Multi-Tenant School, College & University ERP SaaS**  
*SwordNex Technologies Private Limited*

A secure, multi-tenant education operating system unifying 28 functional modules across Web/PWA (React 18 + Tailwind CSS), Enterprise API & WebSocket Gateway (NestJS 10 + Prisma + PostgreSQL 16 RLS), and Mobile (Flutter Android/iOS).

## Documentation
- **Overall Master Documentation:** [SWORDNEX_EDUOS_MASTER_DOCUMENTATION.md](docs/SWORDNEX_EDUOS_MASTER_DOCUMENTATION.md)

## System URLs
- **Web Portal & PWA:** http://localhost:5173
- **Backend REST API:** http://localhost:4000/api/v1
- **Authenticated WebSocket:** ws://localhost:4000/ws
- **API Health:** http://localhost:4000/api/v1/health
- **Swagger Documentation:** http://localhost:4000/api/docs

## Getting Started
```bash
# 1. Install workspace dependencies
pnpm install

# 2. Synchronize database schema, RLS policies, and seed system roles/plans
pnpm --filter @swordnex/api run db:push
pnpm --filter @swordnex/api run db:seed

# 3. Start API and Web servers
pnpm --filter @swordnex/api run start:dev
pnpm --filter @swordnex/web run dev
```

## Verification Suites
```bash
pnpm --filter @swordnex/api run test
pnpm --filter @swordnex/web run test
node tests/v4_comprehensive_suite.mjs
node tests/run_all_verifications.mjs
node tests/load_test.mjs
```
