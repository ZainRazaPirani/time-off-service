import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'time_off_requests' })
export class TimeOffRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ name: 'location_id' })
  locationId!: string;

  @Column({ name: 'leave_type' })
  leaveType!: string;

  @Column({ name: 'start_date', type: 'datetime' })
  startDate!: Date;

  @Column({ name: 'end_date', type: 'datetime' })
  endDate!: Date;

  @Column({ name: 'duration_days', type: 'numeric', precision: 10, scale: 2 })
  durationDays!: number;

  @Column({ name: 'status' })
  status!: string;

  @Column({ name: 'submitted_at', type: 'datetime', nullable: true })
  submittedAt?: Date;

  @Column({ name: 'submitted_balance', type: 'numeric', precision: 10, scale: 2, nullable: true })
  submittedBalance?: number;

  @Column({ name: 'balance_after_request', type: 'numeric', precision: 10, scale: 2, nullable: true })
  balanceAfterRequest?: number;

  @Column({ name: 'approver_id', nullable: true })
  approverId?: string;

  @Column({ name: 'approved_at', type: 'datetime', nullable: true })
  approvedAt?: Date;

  @Column({ name: 'approval_notes', nullable: true })
  approvalNotes?: string;

  @Column({ name: 'hcm_request_id', nullable: true })
  hcmRequestId?: string;

  @Column({ name: 'hcm_status', nullable: true })
  hcmStatus?: string;

  @Column({ name: 'pending_hcm_confirmation', default: false })
  pendingHcmConfirmation?: boolean;

  @Column({ name: 'idempotency_key', nullable: true, unique: true })
  idempotencyKey?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt?: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt?: Date;
}
