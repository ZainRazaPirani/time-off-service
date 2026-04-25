import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TimeOffRequestEntity } from '../../entities/request.entity';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';
import { BalanceModule } from '../balance/balance.module';
import { AuditLogEntity } from '../../entities/audit-log.entity';
import { SyncEventEntity } from '../../entities/sync-event.entity';

@Module({
  imports: [
    BalanceModule,
    TypeOrmModule.forFeature([TimeOffRequestEntity, AuditLogEntity, SyncEventEntity])
  ],
  controllers: [RequestsController],
  providers: [RequestsService],
  exports: [RequestsService],
})
export class RequestsModule {}
