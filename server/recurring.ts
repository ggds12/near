import type { DatabaseSync } from "node:sqlite";
import { today } from "../src/workspace.ts";
import { read, write, transaction } from "./store.ts";
import { createOccurrences } from "./automation.ts";
export function runSchedules(db: DatabaseSync, now = today()) {
  let total = 0;
  const rows = db
    .prepare(`SELECT id FROM workspace WHERE instr(content,'"repeat":')>0`)
    .all();
  for (const { id } of rows) {
    try {
      total += transaction(db, () => {
        const { rev, data } = read(db, Number(id));
        const count = createOccurrences(data, now);
        if (count)
          write(db, Number(id), rev, data, now, undefined, "Scheduler");
        return count;
      });
    } catch {
      console.error(
        "NEAR could not process recurring issues for workspace",
        id,
      );
    }
  }
  return total;
}
