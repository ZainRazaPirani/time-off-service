import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TimeOffRequestEntity } from '../../entities/request.entity';
import { BalanceService } from '../balance/balance.service';
import { HCMService } from '../hcm/hcm.service';
import { AuditLogEntity } from '../../entities/audit-log.entity';
import { SyncEventEntity } from '../../entities/sync-event.entity';

@Injectable()
export class RequestsService {
  constructor(
    @InjectRepository(TimeOffRequestEntity)
    private requestRepo: Repository<TimeOffRequestEntity>,
    private balanceService: BalanceService,
    private hcmService: HCMService,
    @InjectRepository(AuditLogEntity)
    private auditRepo: Repository<AuditLogEntity>,
    @InjectRepository(SyncEventEntity)
    private syncEventRepo: Repository<SyncEventEntity>,
  ) {}

  async createRequest(payload: any) {
    const {
      employeeId,
      locationId,
      leaveType,
      startDate,
      endDate,
      idempotencyKey,
    } = payload;

    // Basic validation
    if (!employeeId || !locationId || !leaveType || !startDate || !endDate) {
      throw new Error('MISSING_FIELDS');
    }

    // Idempotency: return existing if key exists
    if (idempotencyKey) {
      const existing = await this.requestRepo.findOne({ where: { idempotencyKey } });
      if (existing) {
        return { requestId: existing.id, status: existing.status };
      }
    }

    // Calculate duration days
    const dur = this.calculateDuration(new Date(startDate), new Date(endDate));
    // Fetch current balance to use for submittedBalance
    const bal = await this.balanceService.getBalance(employeeId, locationId, leaveType);

    if (dur > bal?.balance) {
      // Insufficient balance
      throw new HttpException(
        {
          code: 'INSUFFICIENT_BALANCE',
          currentBalance: bal?.balance,
          requested: dur,
          deficit: dur - bal?.balance,
        },
        HttpStatus.CONFLICT,
      );
    }

    const req = this.requestRepo.create({
      employeeId,
      locationId,
      leaveType,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      durationDays: dur,
      status: 'SUBMITTED',
      submittedAt: new Date(),
      submittedBalance: bal?.balance,
      balanceAfterRequest: bal?.balance - dur,
      idempotencyKey,
    });
    try {
      await this.requestRepo.save(req);
    } catch (e: any) {
      // Handle race condition on idempotent duplicate submissions
      if (idempotencyKey) {
        const existing = await this.requestRepo.findOne({ where: { idempotencyKey } });
        if (existing) {
          return {
            requestId: existing.id,
            status: existing.status,
            submittedBalance: bal?.balance,
            balanceAfterRequest: bal?.balance - dur,
          };
        }
      }
      throw e;
    }
    // Log SyncEvent for creation (TO_HCM)
    try {
      const evt = this.syncEventRepo.create({
        direction: 'TO_HCM',
        action: 'REQUEST_CREATED',
        entityId: req.id,
        timestamp: new Date(),
        idempotencyKey: idempotencyKey,
        // optional payloads can be added here as JSON string if desired
      } as any);
      await this.syncEventRepo.save(evt);
    } catch (_) {}
    // Audit log
    try {
      const log = this.auditRepo.create({
        timestamp: new Date(),
        action: 'REQUEST_CREATED',
        resourceType: 'time_off_request',
        resourceId: req.id,
        afterState: JSON.stringify(req),
      });
      await this.auditRepo.save(log);
    } catch (_) {}
    return { requestId: req.id, status: req.status, submittedBalance: bal?.balance, balanceAfterRequest: bal?.balance - dur };
  }

  async approveRequest(requestId: string, payload: any) {
    const { approverId, decision, notes } = payload;
    const req = await this.requestRepo.findOne({ where: { id: requestId } });
    if (!req) {
      throw new HttpException('REQUEST_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    // Simple linear flow: SUBMITTED -> APPROVED_L1 or REJECTED
    if (req.status !== 'SUBMITTED') {
      // Allow idempotent re-approval flows: if the decision is APPPROVED, we can re-apply
      if (decision !== 'APPROVED') {
        throw new HttpException('INVALID_STATE_TRANSITION', HttpStatus.BAD_REQUEST);
      }
    }
    req.approverId = approverId;
    req.approvedAt = new Date();
    req.approvalNotes = notes;
    req.status = decision === 'APPROVED' ? 'APPROVED_L1' : 'REJECTED';
    // Mark as awaiting HCM confirmation by default
    req.pendingHcmConfirmation = true;
    await this.requestRepo.save(req);
    // Log SyncEvent for approval (TO_HCM)
    try {
      const evt = this.syncEventRepo.create({
        direction: 'TO_HCM',
        action: 'REQUEST_APPROVED',
        entityId: req.id,
        timestamp: new Date(),
        idempotencyKey: req.idempotencyKey,
      } as any);
      await this.syncEventRepo.save(evt);
    } catch (_) {}
    // Audit log
    try {
      const log = this.auditRepo.create({
        timestamp: new Date(),
        actor: req.employeeId,
        action: 'REQUEST_APPROVED',
        resourceType: 'time_off_request',
        resourceId: req.id,
        afterState: JSON.stringify(req),
      });
      await this.auditRepo.save(log);
    } catch (_) {}
    return { requestId: req.id, status: req.status };
  }

  async getRequestById(requestId: string) {
    const req = await this.requestRepo.findOne({ where: { id: requestId } });
    if (!req) {
      throw new HttpException('REQUEST_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return req;
  }

  async getAuditLogs(requestId: string) {
    // Fetch audit logs for this request id; if no audit table entry, return empty array
    try {
      const logs = await this.auditRepo.find({ where: { resourceId: requestId }, order: { timestamp: 'DESC' } });
      return logs;
    } catch {
      return [];
    }
  }

  // (This duplicate approve method was removed in favor of the single implementation above)

  async confirmHcm(requestId: string, payload: any) {
    const { result } = payload; // 'CONFIRMED' | 'REJECTED'
    const req = await this.requestRepo.findOne({ where: { id: requestId } });
    if (!req) {
      throw new HttpException('REQUEST_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    if (!req.pendingHcmConfirmation) {
      throw new HttpException('NO_PENDING_HCM', HttpStatus.BAD_REQUEST);
    }
    // Attempt to notify mock HCM surface (best-effort)
    try {
      await this.hcmService.confirmRequest(requestId, result);
    } catch {
      // swallow—they will still be able to self-resolve via subsequent calls
    }
    req.hcmStatus = result;
    req.pendingHcmConfirmation = false;
    if (result === 'CONFIRMED') {
      req.status = 'HCM_CONFIRMED';
    } else {
      req.status = 'HCM_REJECTED';
    }
    await this.requestRepo.save(req);
    // Log inbound HCM confirmation (FROM_HCM)
    try {
      const evt = this.syncEventRepo.create({
        direction: 'FROM_HCM',
        action: req.hcmStatus ?? 'HCM_UNKNOWN',
        entityId: req.id,
        timestamp: new Date(),
      } as any);
      await this.syncEventRepo.save(evt);
    } catch (_) {}
    // Audit log
    try {
      const log = this.auditRepo.create({
        timestamp: new Date(),
        actor: 'system',
        action: req.hcmStatus === 'CONFIRMED' ? 'HCM_CONFIRMED' : 'HCM_REJECTED',
        resourceType: 'time_off_request',
        resourceId: req.id,
        afterState: JSON.stringify(req),
      });
      await this.auditRepo.save(log);
    } catch (_) {}
    return { requestId: req.id, status: req.status };
  }

  private calculateDuration(start: Date, end: Date): number {
    const msPerDay = 24 * 60 * 60 * 1000;
    const diff = Math.floor((end.getTime() - start.getTime()) / msPerDay);
    return diff === 0 ? 0.5 : diff;
  }
}
