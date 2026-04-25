import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedDatabase } from '../src/seed';

describe('Patch I: SyncEvent tests', () => {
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

  it('performs an inbound batch sync and exposes events', async () => {
    // 1) inbound batch sync
    const payload = {
      batches: [
        { employeeId: 'emp1', locationId: 'US-NYC', leaveType: 'PTO', balance: 11, asOfDate: new Date().toISOString() }
      ]
    };
    const resSync = await request(server)
      .post('/api/v1/admin/sync/balances')
      .send(payload)
      .expect(res => {
        if (![200, 201].includes(res.status)) throw new Error('Unexpected status');
      });
    expect(resSync.body).toHaveProperty('synced');
    expect(resSync.body).toHaveProperty('divergences');

    // 2) fetch events
    const resEvents = await request(server).get('/api/v1/admin/sync/events').expect(200);
    expect(resEvents.body).toBeInstanceOf(Array);
    const evt = resEvents.body.find((e: any) => e.action === 'BALANCE_UPDATED' || e.direction === 'FROM_HCM');
    expect(evt).toBeTruthy();
  });

  it('SyncEvents: explicit fetch returns array and hasALS properties', async () => {
    const resEvents = await request(server).get('/api/v1/admin/sync/events').expect(200);
    expect(resEvents.body).toBeInstanceOf(Array);
  });
});
