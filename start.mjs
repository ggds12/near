// Opening the project twice should reuse the existing local server.
const url = "http://127.0.0.1:5184/";
let ready = false;
try {
  const response = await fetch(url + "api/health", {
    signal: AbortSignal.timeout(1200),
  });
  const body = await response.json();
  ready =
    response.ok &&
    body.service === "NEAR" &&
    (await (await fetch(url)).text()).includes(
      'name="application-name" content="NEAR"',
    );
} catch {}
if (ready) console.log("NEAR is already running at " + url);
else {
  const { createServer } = await import("vite");
  const server = await createServer({
    server: { host: "127.0.0.1", port: 5184, strictPort: true },
  });
  await server.listen();
  if (process.env.NEAR_DESKTOP) {
    const stop = () => server.close().finally(() => process.exit());
    process.stdin.resume();
    process.stdin.once("end", stop);
    process.once("SIGTERM", stop);
  }
  server.printUrls();
}
