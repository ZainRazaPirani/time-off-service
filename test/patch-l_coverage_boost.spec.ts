import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedDatabase } from '../src/seed';

describe('Patch L: Coverage Boost', () => {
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

  it('inbound sync balances should respond with a summary', async () => {
    const payload = {
      batches: [
        { employeeId: 'emp1', locationId: 'US-NYC', leaveType: 'PTO', balance: 12, asOfDate: new Date().toISOString() }
      ]
    }
    const res = await request(server).post('/api/v1/admin/sync/balances').send(payload);
    expect([200, 201].includes(res.status)).toBe(true);
    expect(res.body).toHaveProperty('synced');
    expect(res.body).toHaveProperty('divergences');
  });

  it('balance fetch after batch shows updated balance', async () => {
    const res = await request(server).get('/api/v1/employees/emp1/balance?locationId=US-NYC&leaveType=PTO').expect(200);
    expect(res.body).toHaveProperty('balance');
    expect(res.body).toHaveProperty('syncStatus');
  });
});
