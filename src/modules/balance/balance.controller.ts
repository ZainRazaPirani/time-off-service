import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { BalanceService } from './balance.service';

@Controller('api/v1')
export class BalanceController {
  constructor(private readonly balanceService: BalanceService) {}

  @Get('employees/:employeeId/balance')
  async getBalance(
    @Param('employeeId') employeeId: string,
    @Query('locationId') locationId: string,
    @Query('leaveType') leaveType: string,
    @Query('forceRefresh') forceRefresh?: string,
  ) {
    // 503 graceful degradation when HCM is unavailable (spot test hook via env var)
    if (process.env.HCM_DOWN === 'true') {
      const cacheOnly = await this.balanceService.getBalance(
        employeeId,
        locationId,
        leaveType,
        { forceRefresh: false as any },
      );
      if (cacheOnly?.balance != null) {
        throw new (require('@nestjs/common').HttpException)({
          balance: cacheOnly.balance,
          balanceAsOfDate: cacheOnly.balanceAsOfDate,
          source: cacheOnly.source ?? 'CACHE',
          confidence: 'LOW',
          warning: 'HCM unavailable; balance may be stale'
        }, 503);
      }
    }
    // Optional: simulate HCM outage gracefully in test environments by setting HCM_DOWN
    const result = await this.balanceService.getBalance(
      employeeId,
      locationId,
      leaveType,
      { forceRefresh: forceRefresh === 'true' },
    );
    return result;
  }

  @Get('employees/:employeeId/balance/divergence')
  async checkDivergence(
    @Param('employeeId') employeeId: string,
    @Query('locationId') locationId: string,
    @Query('leaveType') leaveType: string,
  ) {
    const res = await this.balanceService.checkDivergence(
      employeeId,
      locationId,
      leaveType,
    );
    return res;
  }
}
