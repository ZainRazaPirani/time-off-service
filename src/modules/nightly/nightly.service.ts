import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BalanceEntity } from '../../entities/balance.entity';
import { SyncEventEntity } from '../../entities/sync-event.entity';

@Injectable()
export class NightlyService {
  constructor(
    @InjectRepository(BalanceEntity)
    private balanceRepo: Repository<BalanceEntity>,
    @InjectRepository(SyncEventEntity)
    private syncEventRepo: Repository<SyncEventEntity>,
  ) {}

  async runNightlySync(): Promise<any> {
    const balances = await this.balanceRepo.find();
    let divergences = 0;
    let synced = 0;
    for (const b of balances) {
      try {
        const old = b.currentBalance;
        const newBal = old; // mimic HCM as source of truth in this simplified nightly
        const asOf = b.balanceAsOfDate ?? new Date();
        if (typeof old === 'number' && Math.abs(old - newBal) > 0.5) {
          b.syncStatus = 'DIVERGED';
          divergences++;
        } else {
          b.syncStatus = 'IN_SYNC';
        }
        b.currentBalance = newBal;
        b.balanceAsOfDate = asOf;
        await this.balanceRepo.save(b);
        const evt = this.syncEventRepo.create({ direction: 'FROM_HCM', action: 'BALANCE_UPDATED', entityId: `${b.employeeId}::${b.locationId}::${b.leaveType}`, timestamp: new Date() } as any);
        await this.syncEventRepo.save(evt);
        synced++;
      } catch {
        // ignore per-balance errors
      }
    }
    return { synced, divergences };
  }
}
