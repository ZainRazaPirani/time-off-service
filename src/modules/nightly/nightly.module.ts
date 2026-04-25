import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BalanceEntity } from '../../entities/balance.entity';
import { SyncEventEntity } from '../../entities/sync-event.entity';
import { NightlyService } from './nightly.service';
import { NightlyController } from './nightly.controller';

@Module({
  imports: [TypeOrmModule.forFeature([BalanceEntity, SyncEventEntity])],
  providers: [NightlyService],
  controllers: [NightlyController],
})
export class NightlyModule {}
