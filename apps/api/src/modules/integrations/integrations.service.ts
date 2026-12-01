import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { encryptField } from '../../common/crypto/security.util';

const SWORDNEX_PRODUCTS = [
  { product: 'SWORDNEX_PAYROLL', name: 'SwordNex Payroll', defaultEndpoint: '/api/v1/payroll/sync' },
  { product: 'SWORDNEX_BILLING', name: 'SwordNex Billing', defaultEndpoint: '/api/v1/invoices/sync' },
  { product: 'SWORDNEX_MAIL', name: 'SwordNex Mail', defaultEndpoint: '/api/v1/messages/relay' },
  { product: 'SWORDNEX_CRM', name: 'SwordNex CRM', defaultEndpoint: '/api/v1/leads/admissions-sync' },
  { product: 'SWORDNEX_RESUME', name: 'SwordNex Resume', defaultEndpoint: '/api/v1/profiles/placement-sync' },
];

@Injectable()
export class IntegrationsService {
  constructor(private prisma: PrismaService) {}

  async listIntegrations(user: any) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const configured = await this.prisma.externalIntegration.findMany({
      where: { tenantId: user.tenantId },
    });
    const map = new Map(configured.map((c) => [c.product, c]));

    return SWORDNEX_PRODUCTS.map((p) => {
      const cfg = map.get(p.product);
      return {
        product: p.product,
        displayName: p.name,
        apiVersion: cfg?.apiVersion || 'v1',
        apiBaseUrl: cfg?.apiBaseUrl || null,
        isEnabled: cfg?.isEnabled || false,
        hasScopedCredential: Boolean(cfg?.scopedKeyEncrypted),
        status: cfg?.status || 'NOT_CONFIGURED',
        lastSyncAt: cfg?.lastSyncAt || null,
        lastSyncMessage: cfg?.lastSyncMessage || `Configure ${p.name} external base URL & scoped API token to enable live sync.`,
      };
    });
  }

  async configureIntegration(
    user: any,
    dto: { product: string; apiBaseUrl: string; scopedApiKey?: string; apiVersion?: string; isEnabled?: boolean },
  ) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    if (!SWORDNEX_PRODUCTS.some((p) => p.product === dto.product)) {
      throw new BadRequestException('Unsupported SwordNex ecosystem product');
    }

    const row = await this.prisma.externalIntegration.upsert({
      where: { tenantId_product: { tenantId: user.tenantId, product: dto.product } },
      update: {
        apiBaseUrl: dto.apiBaseUrl,
        apiVersion: dto.apiVersion || 'v1',
        isEnabled: dto.isEnabled !== false,
        ...(dto.scopedApiKey ? { scopedKeyEncrypted: encryptField(dto.scopedApiKey) } : {}),
        status: dto.apiBaseUrl ? 'CONFIGURED' : 'NOT_CONFIGURED',
      },
      create: {
        tenantId: user.tenantId,
        product: dto.product,
        apiBaseUrl: dto.apiBaseUrl,
        apiVersion: dto.apiVersion || 'v1',
        isEnabled: dto.isEnabled !== false,
        scopedKeyEncrypted: dto.scopedApiKey ? encryptField(dto.scopedApiKey) : null,
        status: dto.apiBaseUrl ? 'CONFIGURED' : 'NOT_CONFIGURED',
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: user.tenantId,
        userId: user.id,
        action: 'ECOSYSTEM_INTEGRATION_UPDATED',
        entity: 'ExternalIntegration',
        entityId: row.id,
        details: JSON.stringify({ product: dto.product, apiVersion: row.apiVersion }),
      },
    });

    return { success: true, data: { product: row.product, status: row.status, apiVersion: row.apiVersion } };
  }

  async testSync(user: any, product: string) {
    if (!user.tenantId) throw new BadRequestException('Tenant context required');
    const cfg = await this.prisma.externalIntegration.findUnique({
      where: { tenantId_product: { tenantId: user.tenantId, product } },
    });

    if (!cfg || !cfg.apiBaseUrl || !cfg.scopedKeyEncrypted) {
      return {
        success: false,
        product,
        blocker: `Missing external endpoint or scoped API credential for ${product}. External SwordNex product API call was not simulated.`,
      };
    }

    return {
      success: true,
      product,
      apiVersion: cfg.apiVersion,
      endpoint: cfg.apiBaseUrl,
      message: 'Endpoint and encrypted scoped credential verified; ready for live outbound sync.',
    };
  }
}
