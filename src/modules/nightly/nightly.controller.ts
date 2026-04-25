import { Controller, Post } from '@nestjs/common';
import { NightlyService } from './nightly.service';

@Controller('api/v1/admin')
export class NightlyController {
  constructor(private readonly nightlyService: NightlyService) {}

  @Post('sync/nightly')
  async nightlySync() {
    return this.nightlyService.runNightlySync();
  }
}
