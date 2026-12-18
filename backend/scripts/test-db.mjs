// Recreates the local test database and applies every migration.
// Refuses to touch anything that is not a local "*_test" database.
import { execSync } from 'node:child_process'
import pg from 'pg'

const url = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:pw@127.0.0.1:54329/aura_test'
const u = new URL(url)
const name = u.pathname.slice(1)
if (!['127.0.0.1', 'localhost'].includes(u.hostname) || !name.endsWith('_test')) {
  throw new Error(`test-db: refusing to recreate ${u.hostname}/${name}; it must be a local *_test database`)
}
const admin = new URL(url); admin.pathname = '/postgres'
const c = new pg.Client({ connectionString: admin.toString() })
await c.connect()
await c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
await c.query(`CREATE DATABASE "${name}"`)
await c.end()
execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url } })
