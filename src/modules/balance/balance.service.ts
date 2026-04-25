import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BalanceEntity } from '../../entities/balance.entity';
import { HCMService } from '../hcm/hcm.service';

interface BalanceQueryOptions {
  forceRefresh?: boolean;
}

@Injectable()
export class BalanceService {
  constructor(
    @InjectRepository(BalanceEntity)
    private balanceRepo: Repository<BalanceEntity>,
    private hcmService: HCMService,
  ) {}

  private BALANCE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  async getBalance(
    employeeId: string,
    locationId: string,
    leaveType: string,
    options?: BalanceQueryOptions,
  ): Promise<any> {
    const id = `${employeeId}::${locationId}::${leaveType}`;
    const now = new Date();
    let row = await this.balanceRepo.findOne({ where: { id } });

    const isFresh = row && row.balanceAsOfDate
      ? now.getTime() - new Date(row.balanceAsOfDate).getTime() < this.BALANCE_TTL_MS
      : false;

    if (row && isFresh && !options?.forceRefresh) {
      return {
        employeeId,
        balance: Number(row.currentBalance),
        balanceAsOfDate: row.balanceAsOfDate,
        source: 'CACHE',
        confidence: 'HIGH',
        syncStatus: row.syncStatus ?? 'IN_SYNC',
      };
    }

    // Fetch from HCM as fallback
    const hcm = await this.hcmService.fetchBalance(employeeId, locationId, leaveType);
    const balance = hcm?.balance ?? 0;

    if (!row) {
      row = this.balanceRepo.create({
        id,
        employeeId,
        locationId,
        leaveType,
        currentBalance: balance,
        balanceAsOfDate: new Date(hcm.asOfDate ?? Date.now()),
        syncStatus: 'IN_SYNC',
        hcmMetadata: JSON.stringify(hcm.dimensions ?? {}),
      });
    } else {
      row.currentBalance = balance;
      row.balanceAsOfDate = new Date(hcm.asOfDate ?? Date.now());
      row.hcmMetadata = JSON.stringify(hcm.dimensions ?? {});
      row.syncStatus = 'IN_SYNC';
    }
    await this.balanceRepo.save(row);

    return {
      employeeId,
      balance,
      balanceAsOfDate: row.balanceAsOfDate,
      source: 'HCM',
      confidence: 'HIGH',
      syncStatus: row.syncStatus,
    };
  }

  async checkDivergence(
    employeeId: string,
    locationId: string,
    leaveType: string,
  ) {
    // Fetch current balance (cached or fresh)
    const bal = await this.getBalance(employeeId, locationId, leaveType, { forceRefresh: true });
    // Fetch latest from HCM
    const hcm = await this.hcmService.fetchBalance(employeeId, locationId, leaveType);
    const current = Number(bal?.balance ?? 0);
    const remote = Number(hcm?.balance ?? 0);
    const diverged = Math.abs(current - remote) > 0.5;
    // Persist divergence flag on the local balance record if exists
    if (bal && bal?.balance !== undefined) {
      const id = `${employeeId}::${locationId}::${leaveType}`;
      const existing = await this.balanceRepo.findOne({ where: { id } });
      if (existing) {
        existing.syncStatus = diverged ? 'DIVERGED' : 'IN_SYNC';
        if (hcm?.asOfDate) existing.balanceAsOfDate = new Date(hcm.asOfDate);
        existing.currentBalance = remote;
        await this.balanceRepo.save(existing);
      }
    }
    return {
      employeeId,
      locationId,
      leaveType,
      localBalance: current,
      hcmBalance: remote,
      diverged,
      timestamp: new Date(),
    };
  }
}
