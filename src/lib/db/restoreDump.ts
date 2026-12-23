import type { PGliteInterface, Transaction } from '@electric-sql/pglite';

// Written in the transaction that restores the rows: names the state of the old database they came from,
// and the changes in it that had not synced (listUnsyncedChanges).
const RESTORED_TABLE = 'public.restored_database';

// How much SQL runs at once: Postgres parses a whole batch into memory first.
const BATCH_BYTES = 1024 * 1024;

const [NEWLINE, QUOTE, DOUBLE_QUOTE, DOLLAR, DASH, SEMICOLON, BACKSLASH] = [...'\n\'"$-;\\'].map((c) => c.charCodeAt(0));

/** Where the token that starts at `start` ends, one past its closing `quote`, or the end of the dump. */
function endOf(sql: Uint8Array, quote: Uint8Array, start: number): number {
  for (let at = sql.indexOf(quote[0], start); at !== -1; at = sql.indexOf(quote[0], at + 1)) {
    if (quote.every((byte, i) => sql[at + i] === byte)) return at + quote.length;
  }
  return sql.length;
}

/**
 * Splits pg_dump's SQL into batches of whole statements, about `batchBytes` each, with how much of the
 * dump they reach. A `;` inside a string, a quoted name or a function's body ends nothing. Lines for
 * psql (\restrict) are left out.
 */
export function* splitDump(sql: Uint8Array, batchBytes = BATCH_BYTES): Generator<{ statements: string; end: number }> {
  const decoder = new TextDecoder();
  let start = 0;
  let at = 0;
  while (at < sql.length) {
    const byte = sql[at];
    if (byte === QUOTE || byte === DOUBLE_QUOTE) {
      // A doubled quote inside closes the token and opens the next one.
      at = endOf(sql, sql.subarray(at, at + 1), at + 1);
    } else if (byte === DOLLAR) {
      const tag = sql.subarray(at, sql.indexOf(DOLLAR, at + 1) + 1);
      at = endOf(sql, tag, at + tag.length);
    } else if (byte === DASH && sql[at + 1] === DASH) {
      at = endOf(sql, new Uint8Array([NEWLINE]), at);
    } else if (byte === BACKSLASH) {
      if (at > start) yield { statements: decoder.decode(sql.subarray(start, at)), end: at };
      at = endOf(sql, new Uint8Array([NEWLINE]), at);
      start = at;
    } else {
      at++;
      if (byte === SEMICOLON && at - start >= batchBytes) {
        yield { statements: decoder.decode(sql.subarray(start, at)), end: at };
        start = at;
      }
    }
  }
  if (start < sql.length) yield { statements: decoder.decode(sql.subarray(start)), end: sql.length };
}

/** The state of the old database a dump was made from. */
export interface DumpOrigin {
  fingerprint: string;
  unsynced: string[];
}

/**
 * Restores a dump in one transaction, with the fingerprint and the unsynced changes of the database it
 * came from. Into an empty database only: the tables of an earlier restore make this one fail.
 */
export async function restoreDump(
  database: PGliteInterface,
  sql: Uint8Array,
  { fingerprint, unsynced }: DumpOrigin,
  onProgress: (percent: number) => void = () => {},
): Promise<void> {
  await database.transaction(async (tx: Transaction) => {
    for (const { statements, end } of splitDump(sql)) {
      await tx.exec(statements);
      onProgress(Math.floor((end / sql.length) * 100));
    }
    await tx.exec(`CREATE TABLE ${RESTORED_TABLE} (fingerprint TEXT NOT NULL, unsynced TEXT[] NOT NULL)`);
    await tx.query(`INSERT INTO ${RESTORED_TABLE} VALUES ($1, $2)`, [fingerprint, unsynced]);
  });
}

/**
 * Whether a database has its tables, and what restoreDump noted of the old one, if any. Tables come from a
 * finished restore, or from the first launch with nothing to move. That a database opens proves
 * nothing: a move that was cut short can leave one that is empty.
 */
export async function readRestored(database: PGliteInterface): Promise<{ complete: boolean; origin: DumpOrigin | null }> {
  const { rows } = await database.query<{ complete: boolean; restored: boolean }>(
    `SELECT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public') AS complete, to_regclass('${RESTORED_TABLE}') IS NOT NULL AS restored`,
  );
  const origin = rows[0].restored ? (await database.query<DumpOrigin>(`SELECT fingerprint, unsynced FROM ${RESTORED_TABLE}`)).rows[0] : null;
  return { complete: rows[0].complete, origin };
}
