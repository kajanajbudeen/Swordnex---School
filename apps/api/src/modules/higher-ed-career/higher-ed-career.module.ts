import { Module } from '@nestjs/common';
import { HigherEdCareerService } from './higher-ed-career.service';
import { HigherEdCareerController } from './higher-ed-career.controller';

@Module({
  controllers: [HigherEdCareerController],
  providers: [HigherEdCareerService],
  exports: [HigherEdCareerService],
})
export class HigherEdCareerModule {}
