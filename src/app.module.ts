import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BalanceModule } from './modules/balance/balance.module';
import { RequestsModule } from './modules/requests/requests.module';
import { AdminModule } from './modules/admin/admin.module';
import { BalanceEntity } from './entities/balance.entity';
import { TimeOffRequestEntity } from './entities/request.entity';
import { AuditLogEntity } from './entities/audit-log.entity';
import { SyncEventEntity } from './entities/sync-event.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: 'data/time-off.db',
      entities: [BalanceEntity, TimeOffRequestEntity, AuditLogEntity, SyncEventEntity],
      synchronize: true,
    }),
    BalanceModule,
    RequestsModule,
    AdminModule,
  ],
})
export class AppModule {}
