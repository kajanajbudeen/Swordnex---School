import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { RedisQueueService } from './redis-queue.service';
import { RealtimeGateway } from './realtime.gateway';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [RedisQueueService, RealtimeGateway],
  exports: [RedisQueueService, RealtimeGateway],
})
export class RealtimeModule {}
