import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity({ name: 'audit_logs' })
export class AuditLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'timestamp' })
  timestamp!: Date;

  @Column({ nullable: true })
  actor?: string;

  @Column({ nullable: true })
  action?: string;

  @Column({ name: 'resource_type', nullable: true })
  resourceType?: string;

  @Column({ name: 'resource_id', nullable: true })
  resourceId?: string;

  @Column({ name: 'before_state', type: 'text', nullable: true })
  beforeState?: string;

  @Column({ name: 'after_state', type: 'text', nullable: true })
  afterState?: string;

  @Column({ nullable: true })
  reason?: string;
}
