import { Module } from '@nestjs/common';
import { CampusOpsService } from './campus-ops.service';
import { CampusOpsController } from './campus-ops.controller';

@Module({
  controllers: [CampusOpsController],
  providers: [CampusOpsService],
  exports: [CampusOpsService],
})
export class CampusOpsModule {}
