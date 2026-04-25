import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SyncEventEntity } from '../../entities/sync-event.entity';
import { SyncEventsController } from './sync-events.controller';

@Module({
  imports: [TypeOrmModule.forFeature([SyncEventEntity])],
  controllers: [SyncEventsController],
})
export class SyncEventsModule {}
