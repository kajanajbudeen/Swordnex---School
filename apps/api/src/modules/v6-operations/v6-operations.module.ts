import { Module } from '@nestjs/common';
import { V6OperationsController } from './v6-operations.controller';
import { V6OperationsService } from './v6-operations.service';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [RealtimeModule],
  controllers: [V6OperationsController],
  providers: [V6OperationsService],
})
export class V6OperationsModule {}
