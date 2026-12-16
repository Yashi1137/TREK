import { TripResearchMcp } from './trip-research.mcp';
import { TripResearchService } from './trip-research.service';
import { Module } from '@nestjs/common';

/** Trip research: traveller recommendations from official APIs, for the assistant. Registered in AppModule. */
@Module({
  providers: [TripResearchService, TripResearchMcp],
  exports: [TripResearchService],
})
export class TripResearchModule {}
