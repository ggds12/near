// Run on the server: node server/admin.ts people | link "Name"
import { resolve } from "node:path";
import { setupAccounts } from "./auth.ts";
import { origin } from "./config.ts";
import { claimLink } from "./people.ts";
import { openStore } from "./store.ts";

const [command, name] = process.argv.slice(2);
const db = openStore(resolve(import.meta.dirname, ".."));
setupAccounts(db);
const accounts = db
  .prepare("SELECT id,name,email FROM accounts ORDER BY id")
  .all() as { id: number; name: string; email: string }[];
if (command === "people")
  for (const a of accounts)
    console.log(
      a.name + " · " + (a.email.startsWith("pending:") ? "invited" : "active"),
    );
else if (command === "link") {
  const found = accounts.filter((a) => a.name === name);
  if (found.length !== 1) {
    console.error("Use one exact name from: node server/admin.ts people");
    process.exitCode = 1;
  } else {
    // For an active account this is also how to recover a lost password.
    console.log(claimLink(db, found[0].id, origin));
    console.log("Works once, for 7 days. Send it privately.");
  }
} else {
  console.error('Usage: node server/admin.ts people | link "Name"');
  process.exitCode = 1;
}
db.close();
