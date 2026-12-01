import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPerms = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPerms || requiredPerms.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user) {
      throw new ForbiddenException('Authenticated user context required');
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      return true;
    }

    const roleRow = await this.prisma.role.findFirst({
      where: { code: user.role },
      include: { permissions: { include: { permission: true } } },
    });

    const granted = new Set(roleRow?.permissions.map((rp) => rp.permission.code) || []);
    // Institution admins inherit full non-platform permissions if explicit mapping not customized
    if (user.role === UserRole.INSTITUTION_ADMIN || user.role === UserRole.TENANT_ADMIN) {
      return true;
    }

    const missing = requiredPerms.filter((p) => !granted.has(p));
    if (missing.length > 0) {
      throw new ForbiddenException(`Missing required permission(s): ${missing.join(', ')}`);
    }

    return true;
  }
}
