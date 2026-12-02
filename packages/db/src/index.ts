import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export * from "./schema";

export function createDb(url: string): NeonHttpDatabase<typeof schema> {
  return drizzle(neon(url), { schema });
}

export type Db = ReturnType<typeof createDb>;
