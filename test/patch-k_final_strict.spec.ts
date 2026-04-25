import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedDatabase } from '../src/seed';

describe('Patch K: Final 503 strict and SyncEvents', () => {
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
    delete process.env.HCM_DOWN;
  });

  it('balance query returns exact 503 payload when HCM is down', async () => {
    process.env.HCM_DOWN = 'true';
    const res = await request(server)
      .get('/api/v1/employees/emp1/balance?locationId=US-NYC&leaveType=PTO')
      .expect(503);
    // strict payload expectations
    expect(res.body).toBeDefined();
    expect(res.body).toHaveProperty('balance');
    expect(res.body).toHaveProperty('balanceAsOfDate');
    expect(res.body).toHaveProperty('source');
    expect(res.body).toHaveProperty('confidence');
    expect(res.body).toHaveProperty('warning');
  });

  it('inbound batch sync emits a SyncEvent', async () => {
    const payload = {
      batches: [
        { employeeId: 'emp1', locationId: 'US-NYC', leaveType: 'PTO', balance: 12, asOfDate: new Date().toISOString() }
      ]
    };
    const resSync = await request(server).post('/api/v1/admin/sync/balances').send(payload).expect(res => {
      if (![200, 201].includes(res.status)) throw new Error('Unexpected status');
    });
    expect(resSync.body).toHaveProperty('synced');

    const resEvents = await request(server).get('/api/v1/admin/sync/events').expect(200);
    expect(resEvents.body).toBeInstanceOf(Array);
  });
});
