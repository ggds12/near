// npm run desktop: each system gets its own kind of app.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
if (process.platform === "darwin") {
  const { status } = spawnSync("bash", [join(here, "build.sh")], {
    stdio: "inherit",
  });
  process.exit(status ?? 1);
} else if (process.platform === "win32") {
  const { install } = await import("./windows.mjs");
  install();
} else {
  console.error(
    "There is no desktop app for this system. Run npm start and open http://127.0.0.1:5184 in a browser.",
  );
  process.exit(1);
}
