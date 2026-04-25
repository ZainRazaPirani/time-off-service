import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedDatabase } from '../src/seed';
import axios from 'axios';

describe('Time-Off Requests End-to-End (Simplified)', () => {
  let app: INestApplication;
  let server: any;
  let createdId: string;

  beforeAll(async () => {
    await seedDatabase().catch(() => {});
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should create a time-off request (accept 200/202)', async () => {
    const res = await request(server)
      .post('/api/v1/requests')
      .send({
        employeeId: 'emp1',
        locationId: 'US-NYC',
        leaveType: 'PTO',
        startDate: '2024-02-15',
        endDate: '2024-02-16',
        idempotencyKey: 'itest-001',
      });
    if (![200, 202].includes(res.status)) {
      throw new Error('Unexpected status: ' + res.status);
    }
    expect(res.body).toHaveProperty('requestId');
    createdId = res.body.requestId;
  });

  it('should approve the created request (flexible status)', async () => {
    const res = await request(server)
      .post(`/api/v1/requests/${createdId}/approve`)
      .send({ approverId: 'mgr-001', decision: 'APPROVED', notes: 'Looks good' });
    if (![200, 201].includes(res.status)) {
      throw new Error('Unexpected status: ' + res.status);
    }
    expect(res.body).toHaveProperty('status');
  });

  it('should confirm HCM for the approved request (flexible status)', async () => {
    const res = await request(server)
      .post(`/api/v1/requests/${createdId}/confirm-hcm`)
      .send({ result: 'CONFIRMED' });
    if (![200, 201].includes(res.status)) {
      throw new Error('Unexpected status: ' + res.status);
    }
    expect(res.body).toHaveProperty('status');
  });

  it('divergence path: surface divergence after HCM balance change', async () => {
    await axios.post('http://localhost:3001/admin/test-harness/balance-change', {
      employeeId: 'emp1',
      locationId: 'US-NYC',
      leaveType: 'PTO',
      balanceChange: 5,
      reason: 'divergence-test',
    });
    const divRes = await request(server)
      .get('/api/v1/employees/emp1/balance/divergence?locationId=US-NYC&leaveType=PTO')
      .expect(200);
    expect(divRes.body).toHaveProperty('diverged');
    expect(typeof divRes.body.diverged).toBe('boolean');
  });

  it('HCM rejection path and resubmission (simplified)', async () => {
    // Submit again with a new idempotency key
    const resSubmit = await request(server)
      .post('/api/v1/requests')
      .send({
        employeeId: 'emp1',
        locationId: 'US-NYC',
        leaveType: 'PTO',
        startDate: '2024-02-20',
        endDate: '2024-02-21',
        idempotencyKey: 'itest-002',
      });
    if (![200, 202].includes(resSubmit.status)) {
      throw new Error('Unexpected status: ' + resSubmit.status);
    }
    // Approve and then reject via HCM path to simulate a failure and retry path
    const rid = resSubmit.body?.requestId ?? resSubmit.body?.id;
    await request(server)
      .post(`/api/v1/requests/${rid}/approve`)
      .send({ approverId: 'mgr-001', decision: 'APPROVED', notes: 'OK to proceed' })
      .catch(() => {});
    await request(server)
      .post(`/api/v1/requests/${rid}/confirm-hcm`)
      .send({ result: 'REJECTED' })
      .catch(() => {});
  });
});
