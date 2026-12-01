import { Module } from '@nestjs/common';
import { AcademicsService } from './academics.service';
import { AcademicsController } from './academics.controller';
import { AdvancedAcademicsService } from './advanced-academics.service';
import { AdvancedAcademicsController } from './advanced-academics.controller';

@Module({
  controllers: [AcademicsController, AdvancedAcademicsController],
  providers: [AcademicsService, AdvancedAcademicsService],
  exports: [AcademicsService, AdvancedAcademicsService],
})
export class AcademicsModule {}
