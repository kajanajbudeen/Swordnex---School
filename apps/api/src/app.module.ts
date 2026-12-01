import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { InstitutionsModule } from './modules/institutions/institutions.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { StudentsModule } from './modules/students/students.module';
import { AcademicsModule } from './modules/academics/academics.module';
import { FinanceModule } from './modules/finance/finance.module';
import { HrModule } from './modules/hr/hr.module';
import { CampusOpsModule } from './modules/campus-ops/campus-ops.module';
import { HigherEdCareerModule } from './modules/higher-ed-career/higher-ed-career.module';
import { AiModule } from './modules/ai/ai.module';
import { EnterpriseModule } from './modules/enterprise/enterprise.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { PublicPortalModule } from './modules/public-portal/public-portal.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { V6OperationsModule } from './modules/v6-operations/v6-operations.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 500 }]),
    PrismaModule,
    RealtimeModule,
    HealthModule,
    AuthModule,
    InstitutionsModule,
    RbacModule,
    StudentsModule,
    AcademicsModule,
    FinanceModule,
    HrModule,
    CampusOpsModule,
    HigherEdCareerModule,
    AiModule,
    EnterpriseModule,
    SuperAdminModule,
    PublicPortalModule,
    IntegrationsModule,
    V6OperationsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
