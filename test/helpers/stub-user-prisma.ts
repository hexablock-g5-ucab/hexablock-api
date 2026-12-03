/** A User row as Prisma returns it. */
export interface UserRow {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  role: 'PLAYER' | 'ADMIN';
  createdAt: Date;
}

type Field = keyof UserRow;
type Select = Partial<Record<Field, boolean>>;

/**
 * Stub of the Prisma client's `user.findMany` for the PlayerNames adapter. It
 * never touches a database and interprets only what the adapter sends, the
 * way Prisma does:
 * - a `where` field set to `undefined`, or `{ in: undefined }`, is no filter;
 * - `{ in: [...] }` matches the listed values, and `{ in: [] }` matches none;
 * - `select` is applied.
 * Any other operator throws, so the stub never silently ignores a query.
 */
export class StubUserPrisma {
  private stored: UserRow[] = [];
  private failure?: Error;

  readonly user = {
    findMany: ({
      where = {},
      select,
    }: {
      where?: Partial<Record<Field, unknown>>;
      select?: Select;
    }) =>
      this.run(() =>
        this.stored
          .filter((row) => matches(row, where))
          .map((row) => pick(row, select)),
      ),
  };

  /** Arrange: stores rows without going through an adapter. */
  seed(rows: readonly UserRow[]): this {
    this.stored.push(...structuredClone(rows));
    return this;
  }

  /** Arrange: the next read rejects with `error`. */
  failNextRead(error: Error): this {
    this.failure = error;
    return this;
  }

  private run<T>(action: () => T): Promise<T> {
    if (this.failure) {
      const error = this.failure;
      this.failure = undefined;
      return Promise.reject(error);
    }
    try {
      return Promise.resolve(action());
    } catch (error) {
      return Promise.reject(error as Error);
    }
  }
}

function matches(row: UserRow, where: Partial<Record<Field, unknown>>) {
  return Object.entries(where).every(([field, condition]) => {
    if (condition === undefined) return true;
    if (typeof condition !== 'object' || condition === null) {
      return row[field as Field] === condition;
    }
    const operators = Object.keys(condition);
    const values = (condition as { in?: unknown }).in;
    if (operators.length !== 1 || operators[0] !== 'in') {
      throw new Error(`The stub does not support this filter on ${field}`);
    }
    if (values === undefined) return true;
    if (!Array.isArray(values)) {
      throw new Error(`The stub expects an array in ${field}.in`);
    }
    return values.includes(row[field as Field]);
  });
}

function pick(row: UserRow, select?: Select): Partial<UserRow> {
  if (select === undefined) return structuredClone(row);
  const picked: Partial<Record<Field, unknown>> = {};
  for (const [field, wanted] of Object.entries(select)) {
    if (wanted) picked[field as Field] = row[field as Field];
  }
  return structuredClone(picked) as Partial<UserRow>;
}
