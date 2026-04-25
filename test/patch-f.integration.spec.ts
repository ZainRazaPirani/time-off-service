import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedDatabase } from '../src/seed';

describe('Patch F: Inbound HCM Batch Sync', () => {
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

  it('process a batch update and surface divergence', async () => {
    const payload = {
      batches: [
        {
          employeeId: 'emp1',
          locationId: 'US-NYC',
          leaveType: 'PTO',
          balance: 12,
          asOfDate: new Date().toISOString(),
        },
      ],
    };
    const res = await request(server)
      .post('/api/v1/admin/sync/balances')
      .send(payload);
    expect([200, 201].includes(res.status)).toBe(true);
    expect(res.body).toHaveProperty('synced');
    // divergences may be 0 or more depending on prior state; ensure it's present
    expect(res.body).toHaveProperty('divergences');
  });

  it('verify balance and divergence status after batch', async () => {
    const res = await request(server)
      .get('/api/v1/employees/emp1/balance?locationId=US-NYC&leaveType=PTO')
      .expect(200);
    expect(res.body).toHaveProperty('balance');
    expect(res.body).toHaveProperty('syncStatus');
  });
});
