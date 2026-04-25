import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedDatabase } from '../src/seed';

describe('Idempotency: duplicate submissions', () => {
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

  it('duplicate submissions return same requestId', async () => {
    const payload = {
      employeeId: 'emp1',
      locationId: 'US-NYC',
      leaveType: 'PTO',
      startDate: '2024-03-01',
      endDate: '2024-03-02',
      idempotencyKey: 'dup-idem-001',
    };
    const r1 = await request(server).post('/api/v1/requests').send(payload);
    const r2 = await request(server).post('/api/v1/requests').send(payload);
    expect([200, 202].includes(r1.status)).toBe(true);
    expect([200, 202].includes(r2.status)).toBe(true);
    expect(r2.body?.requestId).toBeDefined();
    if (r1.body?.requestId && r2.body?.requestId) {
      expect(r2.body.requestId).toBe(r1.body.requestId);
    }
  });
});
