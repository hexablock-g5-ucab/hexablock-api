/**
 * Publishes level files through the API, one `PUT /games/{gameId}/levels/{levelId}`
 * per file, with an admin token (UC-103). It is how the bundled Sort levels of
 * the app reach a deployed API; the app repository stays their only source.
 *
 *   npx ts-node --transpile-only scripts/levels/publish-levels.ts <apiBaseUrl> <levelsDir> [--dry-run]
 *
 * The admin access token is read from HEXABLOCK_ADMIN_TOKEN and never printed.
 * `--dry-run` only reads the files and checks that each `levelId` matches its
 * file name; it needs no token and sends nothing.
 *
 * The token is only sent over https, except to localhost. Publishing is
 * idempotent: running it again with the same files keeps every version.
 * It exits with 1 when any file fails, after trying all of them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

interface LevelFile {
  readonly file: string;
  readonly gameId: string;
  readonly levelId: string;
  readonly body: unknown;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const [baseUrl, dir] = args.filter((arg) => arg !== '--dry-run');
  if (!baseUrl || !dir) {
    console.error(
      'Usage: publish-levels.ts <apiBaseUrl> <levelsDir> [--dry-run]',
    );
    return 1;
  }
  const api = parseBaseUrl(baseUrl);
  const levels = readLevels(dir);
  if (levels === null) {
    return 1;
  }
  if (dryRun) {
    for (const level of levels) {
      console.log(`${level.levelId}  ok (${level.gameId}, not sent)`);
    }
    console.log(`${levels.length} level files checked; nothing was sent.`);
    return 0;
  }
  const token = process.env.HEXABLOCK_ADMIN_TOKEN;
  if (!token) {
    console.error('Set HEXABLOCK_ADMIN_TOKEN to an admin access token.');
    return 1;
  }
  return publishAll(api, levels, token);
}

/** The API base without a trailing slash; refuses to send a token over http. */
function parseBaseUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== 'https:' && !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error('apiBaseUrl must use https unless it is localhost.');
  }
  return url.toString().replace(/\/+$/, '');
}

/** Every `*.json` file of `dir`, in file-name order, or null if one is malformed. */
function readLevels(dir: string): LevelFile[] | null {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort();
  if (files.length === 0) {
    console.error('No .json level files found.');
    return null;
  }
  const levels: LevelFile[] = [];
  let malformed = false;
  for (const name of files) {
    const body: unknown = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    const envelope = body as { gameId?: unknown; levelId?: unknown };
    const expectedId = basename(name, '.json');
    if (
      typeof envelope.gameId !== 'string' ||
      envelope.levelId !== expectedId
    ) {
      console.error(
        `${name}: gameId is missing or levelId is not "${expectedId}".`,
      );
      malformed = true;
      continue;
    }
    levels.push({
      file: name,
      gameId: envelope.gameId,
      levelId: expectedId,
      body,
    });
  }
  return malformed ? null : levels;
}

async function publishAll(
  api: string,
  levels: readonly LevelFile[],
  token: string,
): Promise<number> {
  let failures = 0;
  for (const level of levels) {
    const url = `${api}/games/${encodeURIComponent(level.gameId)}/levels/${encodeURIComponent(level.levelId)}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(level.body),
    });
    const answer = (await response.json().catch(() => ({}))) as {
      version?: number;
      detail?: string;
    };
    if (response.status === 200) {
      console.log(`${level.levelId}  200  version ${answer.version}`);
    } else {
      failures++;
      console.log(
        `${level.levelId}  ${response.status}  ${answer.detail ?? 'no problem detail'}`,
      );
    }
  }
  console.log(
    `${levels.length - failures} of ${levels.length} levels published.`,
  );
  return failures === 0 ? 0 : 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    // Only the message: a stack or a request would add nothing for the operator.
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
