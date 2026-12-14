import 'server-only'
import pg from 'pg'

pg.types.setTypeParser(20, Number) // bigint
pg.types.setTypeParser(1082, (day) => day) // date stays 'YYYY-MM-DD'

const keep = globalThis as unknown as { pool?: pg.Pool }
export const pool = (keep.pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 }))

export type Db = Pick<pg.PoolClient, 'query'>
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows are shaped by the SQL beside each call
export type Row = Record<string, any>

export async function rows<T = Row>(sql: string, args: unknown[] = [], db: Db = pool) {
  return (await db.query(sql, args)).rows as T[]
}

export async function tx<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('begin')
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}
