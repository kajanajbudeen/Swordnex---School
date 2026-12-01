import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Executes a database operation inside a transaction scoped by PostgreSQL Row-Level Security.
   */
  async runWithTenantRls<T>(
    tenantId: string | null | undefined,
    isPlatformAdmin: boolean,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.is_platform_admin', ${isPlatformAdmin ? 'true' : 'false'}, true)`;
      if (tenantId) {
        await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
      } else {
        await tx.$executeRaw`SELECT set_config('app.current_tenant_id', '', true)`;
      }
      return fn(tx);
    });
  }
}
