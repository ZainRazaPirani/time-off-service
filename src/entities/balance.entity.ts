import { Entity, PrimaryColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'employee_balances' })
export class BalanceEntity {
  @PrimaryColumn('text')
  id!: string; // composite-id or UUID

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ name: 'location_id' })
  locationId!: string;

  @Column({ name: 'leave_type' })
  leaveType!: string;

  @Column({ type: 'numeric', precision: 10, scale: 2, name: 'current_balance' })
  currentBalance!: number;

  @Column({ name: 'balance_as_of_date', type: 'datetime' })
  balanceAsOfDate!: Date;

  @Column({ name: 'cache_ttl_expires', type: 'datetime', nullable: true })
  cacheTtlExpires?: Date;

  @Column({ name: 'last_sync_attempt', type: 'datetime', nullable: true })
  lastSyncAttempt?: Date;

  @Column({ name: 'sync_status', default: 'IN_SYNC' })
  syncStatus!: string;

  @Column({ name: 'hcm_metadata', type: 'text', nullable: true })
  hcmMetadata?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt?: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt?: Date;
}
