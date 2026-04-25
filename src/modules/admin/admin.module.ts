import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BalanceEntity } from '../../entities/balance.entity';
import { TimeOffRequestEntity } from '../../entities/request.entity';
import { AuditLogEntity } from '../../entities/audit-log.entity';
import { SyncEventEntity } from '../../entities/sync-event.entity';
import { NightlyModule } from '../nightly/nightly.module';
import { SyncController } from './sync.controller';
import { NightlyController } from '../nightly/nightly.controller';
import { BalanceModule } from '../balance/balance.module';
import { SyncEventsModule } from './sync-events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([BalanceEntity, TimeOffRequestEntity, AuditLogEntity, SyncEventEntity]),
    NightlyModule,
    BalanceModule,
    SyncEventsModule
  ],
  controllers: [SyncController],
})
export class AdminModule {}
