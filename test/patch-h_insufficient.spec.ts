import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedDatabase } from '../src/seed';

describe('Patch H: Insufficient Balance', () => {
  let app: INestApplication;
  let server: any;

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

  it('returns 409 when requesting more than available balance', async () => {
    const payload = {
      employeeId: 'emp1',
      locationId: 'US-NYC',
      leaveType: 'PTO',
      // 15 days duration based on 2024-02-01 to 2024-02-16 (15 days)
      startDate: '2024-02-01',
      endDate: '2024-02-16',
      idempotencyKey: 'edge-insuff-001',
    };
    const res = await request(server)
      .post('/api/v1/requests')
      .send(payload)
      .expect(409);
    expect(res.body).toHaveProperty('currentBalance');
    expect(res.body).toHaveProperty('requested');
    expect(res.body).toHaveProperty('deficit');
  });
});
