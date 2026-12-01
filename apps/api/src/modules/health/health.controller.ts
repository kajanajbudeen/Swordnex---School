import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisQueueService } from '../realtime/redis-queue.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisQueue: RedisQueueService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Get()
  @ApiOperation({ summary: 'System Liveness & Degraded Dependency Telemetry' })
  @ApiResponse({ status: 200, description: 'Application, Database, Redis & WebSocket status' })
  async checkHealth() {
    let dbStatus = 'healthy';
    let dbLatencyMs = 0;
    const start = Date.now();

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbLatencyMs = Date.now() - start;
    } catch {
      dbStatus = 'degraded';
    }

    const queueStatus = this.redisQueue.getStatus();
    const overallStatus = dbStatus !== 'healthy' || queueStatus.degraded ? 'degraded' : 'ok';

    return {
      status: overallStatus,
      service: 'SwordNex EduOS v2 Enterprise API',
      version: '2.0.0',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
      },
      redisAndQueue: queueStatus,
      websocket: {
        path: '/ws',
        connectedClients: this.realtime.getConnectedCount(),
      },
      environment: process.env.NODE_ENV || 'development',
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Strict Readiness Probe for Load Balancers & Kubernetes' })
  async checkReadiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('PostgreSQL not ready');
    }
    const queueStatus = this.redisQueue.getStatus();
    if (queueStatus.degradedInProduction) {
      throw new ServiceUnavailableException('Redis/BullMQ required in production');
    }
    return { ready: true, timestamp: new Date().toISOString(), redisConnected: queueStatus.redisConnected };
  }
}
