import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkout, CheckoutError, type Journal } from "./checkout.ts";
export function localJournal(db: DatabaseSync, migration: string): Journal {
  db.exec("PRAGMA busy_timeout=5000");
  db.exec("BEGIN IMMEDIATE");
  try {
    if (
      !db
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type='table' AND name='checkouts'",
        )
        .get()
    )
      db.exec(migration);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return {
    async get(sql, ...params) {
      return db.prepare(sql).get(...params);
    },
    async all(sql, ...params) {
      return db.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      return Number(db.prepare(sql).run(...params).changes);
    },
  };
}
export async function run() {
  const db = new DatabaseSync(process.argv[2]);
  try {
    const { op, body } = JSON.parse(readFileSync(0, "utf8"));
    const data = await checkout(
      localJournal(
        db,
        readFileSync(resolve("drizzle/0000_checkouts.sql"), "utf8"),
      ),
      process.env,
      "desktop",
      op,
      body,
    );
    console.log(JSON.stringify({ status: 200, data }));
  } catch (e) {
    const known = e instanceof CheckoutError;
    console.log(
      JSON.stringify({
        status: known ? e.status : 502,
        data: {
          error: known
            ? e.message
            : "Provider unavailable. Check activity before retrying.",
        },
      }),
    );
  } finally {
    db.close();
  }
}
