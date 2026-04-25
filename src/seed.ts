import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { BalanceEntity } from './entities/balance.entity';
import { TimeOffRequestEntity } from './entities/request.entity';

const dataSource = new DataSource({
  type: 'sqlite',
  database: 'data/time-off.db',
  entities: [BalanceEntity, TimeOffRequestEntity],
  synchronize: true,
});

async function seedDatabase() {
  await dataSource.initialize();
  const repo = dataSource.getRepository(BalanceEntity);
  // Seed a couple of balances for quick tests
  const rows = [
    {
      id: 'emp1::US-NYC::PTO',
      employeeId: 'emp1',
      locationId: 'US-NYC',
      leaveType: 'PTO',
      currentBalance: 10,
      balanceAsOfDate: new Date(),
      syncStatus: 'IN_SYNC',
    },
    {
      id: 'emp1::US-NYC::SICK',
      employeeId: 'emp1',
      locationId: 'US-NYC',
      leaveType: 'SICK',
      currentBalance: 5,
      balanceAsOfDate: new Date(),
      syncStatus: 'IN_SYNC',
    },
  ];
  for (const r of rows) {
    if (!(await repo.findOne({ where: { id: r['id'] } }))) {
      await repo.save(repo.create(r));
    }
  }
  console.log('Seeded sample balances');
  await dataSource.destroy();
}

export { seedDatabase };

if (require.main === module) {
  seedDatabase().catch((e) => {
    console.error(e);
  });
}
