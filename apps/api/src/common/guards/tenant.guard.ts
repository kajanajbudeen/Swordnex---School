import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';

@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user) return true;

    const headerTenantId = req.headers['x-tenant-id'];
    if (headerTenantId && user.role !== UserRole.SUPER_ADMIN && headerTenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant header spoofing blocked by tenant isolation policy');
    }

    const queryTenantId = req.query?.tenantId;
    if (queryTenantId && user.role !== UserRole.SUPER_ADMIN && queryTenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant query access forbidden');
    }

    return true;
  }
}
