import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const DATABASE_URL = process.env.DATABASE_URL;

let pool: Pool | null = null;
let dbInstance: ReturnType<typeof drizzle> | null = null;

export const isDbEnabled = Boolean(DATABASE_URL);

if (isDbEnabled) {
  const ssl = process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined as any;
  pool = new Pool({ connectionString: DATABASE_URL, ssl });
  dbInstance = drizzle(pool);
}

export const db = dbInstance as NonNullable<typeof dbInstance>;
export { pool };
