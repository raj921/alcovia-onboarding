import { readFileSync } from 'node:fs'
import { pool } from '../lib/db.ts'
import { seedDemo } from '../lib/demo.ts'
import { setup } from '../lib/engine.ts'

await pool.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'))
await setup()
const { rows } = await pool.query('select 1 from students limit 1')
if (!rows.length) await seedDemo()
await pool.end()
console.log('Database ready')
