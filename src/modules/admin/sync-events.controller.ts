import { Controller, Get } from '@nestjs/common';
import { SyncEventEntity } from '../../entities/sync-event.entity';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';

@Controller('api/v1/admin/sync')
export class SyncEventsController {
  constructor(
    @InjectRepository(SyncEventEntity)
    private eventRepo: Repository<SyncEventEntity>,
  ) {}

  @Get('events')
  async getEvents() {
    return this.eventRepo.find({ take: 100, order: { timestamp: 'DESC' } });
  }
}
