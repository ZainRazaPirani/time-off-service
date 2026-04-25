import { Controller, Post, Body } from '@nestjs/common';
import { BalanceEntity } from '../../entities/balance.entity';
import { SyncEventEntity } from '../../entities/sync-event.entity';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';

@Controller('api/v1/admin/sync')
export class SyncController {
  constructor(
    @InjectRepository(BalanceEntity)
    private balanceRepo: Repository<BalanceEntity>,
    @InjectRepository(SyncEventEntity)
    private syncEventRepo: Repository<SyncEventEntity>,
  ) {}

  @Post('balances')
  async syncBalances(@Body() payload: any) {
    const batches = payload?.batches ?? [];
    let divergences = 0;
    for (const b of batches) {
      const { employeeId, locationId, leaveType, balance, asOfDate } = b;
      const id = `${employeeId}::${locationId}::${leaveType}`;
      const existing = await this.balanceRepo.findOne({ where: { id } });
      const asOf = asOfDate ? new Date(asOfDate) : new Date();
      let entity: any = existing;
      const old = existing?.currentBalance ?? null;
      if (!entity) {
        entity = this.balanceRepo.create({
          id,
          employeeId,
          locationId,
          leaveType,
          currentBalance: balance,
          balanceAsOfDate: asOf,
          syncStatus: old != null && Math.abs((old as number) - balance) > 0.5 ? 'DIVERGED' : 'IN_SYNC',
        });
      } else {
        entity.currentBalance = balance;
        entity.balanceAsOfDate = asOf;
        entity.syncStatus = old != null && Math.abs((old as number) - balance) > 0.5 ? 'DIVERGED' : 'IN_SYNC';
        if (entity.syncStatus === 'DIVERGED') divergences++;
      }
      await this.balanceRepo.save(entity);
      // Emit inbound SyncEvent for traceability
      try {
        const evt = this.syncEventRepo.create({ direction: 'FROM_HCM', action: 'BALANCE_UPDATED', entityId: id, timestamp: new Date() } as any);
        await this.syncEventRepo.save(evt);
      } catch {
        // ignore
      }
    }
    return { synced: batches.length, divergences };
  }
}
