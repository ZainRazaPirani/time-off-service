import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity({ name: 'sync_events' })
export class SyncEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @CreateDateColumn({ name: 'timestamp' })
  timestamp!: Date;

  @Column({ length: 20 })
  direction!: string; // TO_HCM / FROM_HCM

  @Column({ length: 100 })
  action!: string; // BALANCE_UPDATED, REQUEST_CREATED, REQUEST_SUBMITTED, APPROVED, HCM_CONFIRMED, HCM_REJECTED, etc.

  @Column({ name: 'entity_id' })
  entityId!: string; // correlates to request or balance row id

  @Column({ nullable: true, name: 'http_status' })
  httpStatus?: number;

  @Column({ nullable: true, name: 'error_code' })
  errorCode?: string;

  @Column({ nullable: true, name: 'error_message' })
  errorMessage?: string;

  @Column({ nullable: true, name: 'retry_count' })
  retryCount?: number;

  @Column({ nullable: true, name: 'idempotency_key' })
  idempotencyKey?: string;

  @Column({ nullable: true, name: 'resolved_at', type: 'datetime' })
  resolvedAt?: Date;
}
