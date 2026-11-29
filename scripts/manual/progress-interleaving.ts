/**
 * Manual check of BR-101-5 against a local PostgreSQL (UC-101). It is not part
 * of any test suite: an automated integration test waits for the professor's
 * answer on the e2e/integration exception.
 *
 * It only ever connects to the docker-compose database on localhost, in its own
 * schema `progress_manual`, which it drops and rebuilds from the committed
 * migrations. It ignores DATABASE_URL and `.env`.
 *
 *   npx ts-node --transpile-only scripts/manual/progress-interleaving.ts [--naive]
 *
 * `--naive` reads the stored progress outside the lock (find, then update), the
 * lost-update pattern, to show that the scenarios detect it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import type { ProgressRepository } from '../../src/application/ports/progress-repository.port';
import { SyncProgressUseCase } from '../../src/application/use-cases/progress/sync-progress.use-case';
import { GameProgress } from '../../src/domain/progress/game-progress';
import { PrismaProgressRepository } from '../../src/infrastructure/prisma/prisma-progress.repository';

const SCHEMA = 'progress_manual';
const URL = `postgresql://hexablock:hexablock@localhost:5432/hexablock?schema=${SCHEMA}`;
const NAIVE = process.argv.includes('--naive');
const COMPLETED = new Date('2026-11-29T10:00:00.000Z');

function assertLocal(url: string): void {
  const parsed = new globalThis.URL(url);
  if (
    !['localhost', '127.0.0.1'].includes(parsed.hostname) ||
    parsed.searchParams.get('schema') !== SCHEMA
  ) {
    throw new Error('Refusing to run outside the local progress_manual schema');
  }
}

const client = () => new PrismaClient({ datasources: { db: { url: URL } } });

async function rebuildSchema(db: PrismaClient): Promise<void> {
  await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
  await db.$executeRawUnsafe(`CREATE SCHEMA "${SCHEMA}"`);
  const root = join(__dirname, '..', '..', 'prisma', 'migrations');
  const migrations = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const name of migrations) {
    const sql = readFileSync(join(root, name, 'migration.sql'), 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    for (const statement of sql.split(/;\s*(?:\n|$)/)) {
      if (statement.trim()) await db.$executeRawUnsafe(statement);
    }
    console.log(`  applied migration ${name}`);
  }
}

/** The lost-update pattern: the stored progress is read before the lock. */
function naive(repository: ProgressRepository): ProgressRepository {
  return {
    find: (userId, gameId) => repository.find(userId, gameId),
    update: async (userId, gameId, change) => {
      const stored = await repository.find(userId, gameId);
      return repository.update(userId, gameId, () => change(stored));
    },
  };
}

/** Resolves once `count` sessions wait on a lock of a progress table. */
async function waitForLockWaiters(
  monitor: PrismaClient,
  count: number,
): Promise<number> {
  const started = Date.now();
  for (;;) {
    const [{ n }] = await monitor.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'
        AND query ILIKE '%Progress%'`;
    if (n >= count) return Date.now() - started;
    if (Date.now() - started > 3000) {
      throw new Error(`Only ${n} of ${count} sessions waited on the lock`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** Runs `hold` in a transaction that stays open until `release` is called. */
function holdTransaction(
  db: PrismaClient,
  hold: (
    tx: Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
  ) => Promise<unknown>,
  rollback: boolean,
) {
  let release!: () => void;
  let ready!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  const held = new Promise<void>((resolve) => (ready = resolve));
  const done = db
    .$transaction(
      async (tx) => {
        await hold(tx);
        ready();
        await released;
        if (rollback) throw new Error('rollback');
      },
      { timeout: 20000 },
    )
    .catch((error: Error) => {
      if (error.message !== 'rollback') throw error;
    });
  return { held, release, done };
}

function summary(progress: GameProgress | null) {
  return progress === null
    ? null
    : {
        bestScore: progress.bestScore,
        data: progress.data,
        levels: progress.levels.map(
          (level) =>
            `${level.levelId}:${level.bestScore}:${level.completed ? 'completed' : 'open'}`,
        ),
      };
}

function check(label: string, ok: boolean): boolean {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`);
  return ok;
}

async function main(): Promise<void> {
  assertLocal(URL);
  const app = client();
  const locker = client();
  const monitor = client();
  const results: boolean[] = [];
  try {
    console.log(
      `Mode: ${NAIVE ? 'naive (find outside the lock)' : 'PrismaProgressRepository.update'}`,
    );
    console.log(`Target: localhost:5432/hexablock, schema ${SCHEMA}`);
    await rebuildSchema(app);

    const adapter = new PrismaProgressRepository(app);
    const repository = NAIVE ? naive(adapter) : adapter;
    const sync = new SyncProgressUseCase(repository, new Map());

    for (const id of ['manual-a', 'manual-b', 'manual-c']) {
      await app.user.create({
        data: {
          id,
          email: `${id}@example.test`,
          passwordHash: 'x',
          displayName: id,
        },
      });
    }
    const seed = (
      userId: string,
      gameId: 'hexa-sort' | 'hexa-lines',
      bestScore: number,
      data: object,
    ) =>
      adapter.update(userId, gameId, () =>
        GameProgress.create({
          userId,
          gameId,
          bestScore,
          data: data as Record<string, unknown>,
          levels: [],
        }),
      );
    await seed('manual-b', 'hexa-sort', 100, { coins: 1 });
    await seed('manual-b', 'hexa-lines', 7000, { owner: 'b-lines' });
    await seed('manual-a', 'hexa-sort', 9000, { owner: 'a' });

    // Scenario 1: two syncs wait on a held row lock, then run.
    console.log('\nScenario 1: overlapping syncs of stored progress');
    console.log(
      '  stored: ',
      JSON.stringify(summary(await adapter.find('manual-b', 'hexa-sort'))),
    );
    const lock = holdTransaction(
      locker,
      (tx) =>
        tx.$queryRaw`SELECT 1 FROM "GameProgress" WHERE "userId" = 'manual-b' AND "gameId" = 'hexa-sort' FOR UPDATE`,
      false,
    );
    await lock.held;
    const betterScore = sync.execute({
      userId: 'manual-b',
      gameId: 'hexa-sort',
      bestScore: 900,
      levels: [{ levelId: 'sort-001', bestScore: 900, completedAt: COMPLETED }],
    });
    const newData = sync.execute({
      userId: 'manual-b',
      gameId: 'hexa-sort',
      bestScore: 0,
      data: { coins: 7 },
      levels: [{ levelId: 'sort-002', bestScore: 300, completedAt: COMPLETED }],
    });
    const waited = await waitForLockWaiters(monitor, 2);
    console.log(
      `  both syncs waiting on the lock after ${waited} ms; releasing it`,
    );
    lock.release();
    await lock.done;
    const [a, b] = await Promise.allSettled([betterScore, newData]);
    console.log(
      '  sync A (bestScore 900, completes sort-001):',
      a.status,
      a.status === 'fulfilled'
        ? JSON.stringify(summary(a.value))
        : String(a.reason),
    );
    console.log(
      '  sync B (data coins 7, completes sort-002): ',
      b.status,
      b.status === 'fulfilled'
        ? JSON.stringify(summary(b.value))
        : String(b.reason),
    );
    const final1 = await adapter.find('manual-b', 'hexa-sort');
    console.log('  final:  ', JSON.stringify(summary(final1)));
    results.push(
      check(
        'both syncs succeeded',
        a.status === 'fulfilled' && b.status === 'fulfilled',
      ),
      check('bestScore is 900', final1?.bestScore === 900),
      check(
        'data is {"coins":7}',
        JSON.stringify(final1?.data) === '{"coins":7}',
      ),
      check(
        'sort-001 and sort-002 are completed',
        final1?.levels.filter((l) => l.completed).length === 2,
      ),
      check(
        'another game and another player are unchanged',
        (await adapter.find('manual-b', 'hexa-lines'))?.bestScore === 7000 &&
          (await adapter.find('manual-a', 'hexa-sort'))?.bestScore === 9000,
      ),
    );

    // Scenario 2: the first sync of a game, twice at once. A held, uncommitted
    // insert of the same row makes both wait, then it is rolled back.
    console.log('\nScenario 2: two first syncs at once');
    const insert = holdTransaction(
      locker,
      (tx) =>
        tx.$executeRaw`INSERT INTO "GameProgress" ("userId", "gameId", "updatedAt") VALUES ('manual-c', 'hexa-sort', now())`,
      true,
    );
    await insert.held;
    const first = sync.execute({
      userId: 'manual-c',
      gameId: 'hexa-sort',
      bestScore: 500,
      levels: [{ levelId: 'sort-001', bestScore: 500, completedAt: COMPLETED }],
    });
    const second = sync.execute({
      userId: 'manual-c',
      gameId: 'hexa-sort',
      bestScore: 50,
      data: { coins: 3 },
      levels: [{ levelId: 'sort-002', bestScore: 50, completedAt: null }],
    });
    const waited2 = await waitForLockWaiters(monitor, 2);
    console.log(
      `  both syncs waiting on the held insert after ${waited2} ms; rolling it back`,
    );
    insert.release();
    await insert.done;
    const [c, d] = await Promise.allSettled([first, second]);
    console.log(
      '  sync C (bestScore 500, completes sort-001):',
      c.status,
      c.status === 'rejected' ? String(c.reason) : '',
    );
    console.log(
      '  sync D (data coins 3, opens sort-002):     ',
      d.status,
      d.status === 'rejected' ? String(d.reason) : '',
    );
    const final2 = await adapter.find('manual-c', 'hexa-sort');
    console.log('  final:  ', JSON.stringify(summary(final2)));
    results.push(
      check(
        'both first syncs succeeded (no unique violation)',
        c.status === 'fulfilled' && d.status === 'fulfilled',
      ),
      check('bestScore is 500', final2?.bestScore === 500),
      check(
        'data is {"coins":3}',
        JSON.stringify(final2?.data) === '{"coins":3}',
      ),
      check(
        'sort-001 completed and sort-002 stored',
        JSON.stringify(final2?.levels.map((l) => [l.levelId, l.completed])) ===
          '[["sort-001",true],["sort-002",false]]',
      ),
    );
  } finally {
    await Promise.all([
      app.$disconnect(),
      locker.$disconnect(),
      monitor.$disconnect(),
    ]);
  }
  const failed = results.filter((ok) => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
