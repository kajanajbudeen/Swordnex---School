import { Injectable, OnModuleInit, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';
import { Queue } from 'bullmq';

@Injectable()
export class RedisQueueService implements OnModuleInit, OnModuleDestroy {
  private redis: Redis | null = null;
  private pubClient: Redis | null = null;
  private redisAvailable = false;
  private notificationQueue: Queue | null = null;
  private deadLetterQueue: Queue | null = null;
  private memoryCache = new Map<string, { value: string; expiresAt: number }>();

  async onModuleInit() {
    const host = process.env.REDIS_HOST;
    const url = process.env.REDIS_URL;
    if (!host && !url) {
      this.redisAvailable = false;
      return;
    }

    try {
      const opts = { lazyConnect: true, maxRetriesPerRequest: 2, enableOfflineQueue: false };
      this.redis = url
        ? new Redis(url, opts)
        : new Redis({ host: host || '127.0.0.1', port: Number(process.env.REDIS_PORT || 6379), password: process.env.REDIS_PASSWORD || undefined, ...opts });
      await this.redis.connect();
      await this.redis.ping();
      this.pubClient = this.redis.duplicate();
      await this.pubClient.connect();
      this.redisAvailable = true;
      this.notificationQueue = new Queue('swordnex-notifications', { connection: this.redis as any });
      this.deadLetterQueue = new Queue('swordnex-notifications-dlq', { connection: this.redis as any });
    } catch {
      this.redisAvailable = false;
      try { this.redis?.disconnect(); } catch {}
      try { this.pubClient?.disconnect(); } catch {}
      this.redis = null;
      this.pubClient = null;
    }
  }

  async onModuleDestroy() {
    try { await this.notificationQueue?.close(); } catch {}
    try { await this.deadLetterQueue?.close(); } catch {}
    try { await this.pubClient?.quit(); } catch {}
    try { await this.redis?.quit(); } catch {}
  }

  getStatus() {
    const isProd = process.env.NODE_ENV === 'production';
    return {
      redisConnected: this.redisAvailable,
      degraded: !this.redisAvailable,
      degradedInProduction: isProd && !this.redisAvailable,
      mode: this.redisAvailable ? 'REDIS_AND_BULLMQ_ACTIVE' : 'DEGRADED_NON_PROD_MEMORY_AND_DB_FALLBACK',
      cacheEntries: this.memoryCache.size,
      pubSubReady: Boolean(this.pubClient && this.redisAvailable),
      deadLetterQueueReady: Boolean(this.deadLetterQueue && this.redisAvailable),
    };
  }

  tenantKey(tenantId: string, namespace: string, key: string): string {
    return `tenant:${tenantId}:${namespace}:${key}`;
  }

  async setTenantCache(tenantId: string, namespace: string, key: string, value: any, ttlSeconds = 120) {
    const fullKey = this.tenantKey(tenantId, namespace, key);
    const serialized = JSON.stringify(value);
    if (this.redisAvailable && this.redis) {
      await this.redis.set(fullKey, serialized, 'EX', ttlSeconds);
      return;
    }
    this.memoryCache.set(fullKey, { value: serialized, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async getTenantCache<T = any>(tenantId: string, namespace: string, key: string): Promise<T | null> {
    const fullKey = this.tenantKey(tenantId, namespace, key);
    if (this.redisAvailable && this.redis) {
      const raw = await this.redis.get(fullKey);
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const entry = this.memoryCache.get(fullKey);
    if (!entry || entry.expiresAt < Date.now()) {
      this.memoryCache.delete(fullKey);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async invalidateTenantNamespace(tenantId: string, namespace: string) {
    const prefix = `tenant:${tenantId}:${namespace}:`;
    if (this.redisAvailable && this.redis) {
      const keys = await this.redis.keys(`${prefix}*`);
      if (keys.length) await this.redis.del(...keys);
      return;
    }
    for (const k of this.memoryCache.keys()) {
      if (k.startsWith(prefix)) this.memoryCache.delete(k);
    }
  }

  async publishRealtimeEvent(tenantId: string, event: string, payload: any): Promise<boolean> {
    if (!this.redisAvailable || !this.pubClient) return false;
    await this.pubClient.publish(`swordnex:ws:${tenantId}`, JSON.stringify({ event, payload, emittedAt: new Date().toISOString() }));
    return true;
  }

  async enqueueJob(jobName: string, payload: any): Promise<{ queuedVia: string }> {
    if (this.redisAvailable && this.notificationQueue) {
      await this.notificationQueue.add(jobName, payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 500,
        removeOnFail: false,
      });
      return { queuedVia: 'BULLMQ_REDIS' };
    }
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Production background queues require active Redis/BullMQ connection');
    }
    return { queuedVia: 'POSTGRES_FALLBACK_QUEUE_NON_PROD' };
  }

  async moveToDeadLetterQueue(jobName: string, payload: any, errorReason: string) {
    if (this.redisAvailable && this.deadLetterQueue) {
      await this.deadLetterQueue.add(`${jobName}:dlq`, { payload, errorReason, failedAt: new Date().toISOString() });
      return { recordedIn: 'BULLMQ_DLQ' };
    }
    return { recordedIn: 'POSTGRES_AUDIT_LOG_ONLY' };
  }
}
