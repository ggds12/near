import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import { useEffect, useRef, useState } from "react";
import { endpoint, type Workspace } from "./workspace";
import { Access } from "./Accounts";
import { SignIn } from "./SignIn";
import {
  type Session,
  inviteCode,
  landing,
  post,
  rememberSpace,
  teamId,
  teamUrl,
} from "./access";
import { App } from "./App";
import { ask, Asker } from "./Ask";
import { applyTheme } from "./themes";
import "./style.css";
import "./accounts.css";
import "./operations.css";
import "./shell.css";
import "./signin.css";
import "./depth.css";
import "./motion.css";
import "./controls.css";

type Snapshot = {
  seen: Record<number, string>;
  workspaceId: number;
  rev: number;
  data: Workspace;
};
const root = createRoot(document.getElementById("root")!);
function denied() {
  root.render(
    <div className="auth-page">
      <div className="auth-box">
        <h1>Access unavailable</h1>
        <p>
          Your session ended or you no longer have access to this workspace.
        </p>
        <a className="primary" href="/">
          Back to NEAR
        </a>
      </div>
    </div>,
  );
}
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((k) => Object.hasOwn(right, k) && equal(left[k], right[k]))
  );
}
// Rebase independent edits only. Shared changes to the same issue require review.
function rebase(base: Workspace, local: Workspace, remote: Workspace) {
  const kept = new Set(local.issues.map((i) => i.id));
  const gone = base.issues.filter((i) => !kept.has(i.id));
  for (const item of gone) {
    const now = remote.issues.find((i) => i.id === item.id);
    if (now && !equal(now, item)) return;
  }
  if (gone.length) {
    const without = (db: Workspace) => ({
      ...db,
      issues: db.issues.filter((i) => !gone.some((g) => g.id === i.id)),
    });
    base = without(base);
    remote = without(remote);
  }
  if (
    base.issues.length !== local.issues.length ||
    local.issues.some((v, j) => v.id !== base.issues[j].id)
  )
    return;
  const merged = structuredClone(remote);
  for (const field of Object.keys({
    ...base,
    ...local,
  }) as (keyof Workspace)[]) {
    // The server decides which numbers are taken.
    if (field === "lastIssue" || equal(base[field], local[field])) continue;
    if (field !== "issues") {
      if (!equal(base[field], remote[field])) return;
      Object.assign(merged, { [field]: local[field] });
      continue;
    }
    for (const [idx, item] of local.issues.entries()) {
      if (equal(item, base.issues[idx])) continue;
      const target = remote.issues.findIndex((v) => v.id === item.id);
      if (target < 0 || !equal(remote.issues[target], base.issues[idx])) return;
      merged.issues[target] = item;
    }
  }
  return merged;
}
function Root({ initial, session }: { initial: Snapshot; session: Session }) {
  const [seen, setSeen] = useState(initial.seen);
  const [db, setDb] = useState(initial.data);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState<number[]>([]);
  const [connected, setConnected] = useState(false);
  const queue = useRef(Promise.resolve());
  const current = useRef(initial);
  const localChanges = useRef(0);
  const failed = useRef(false);
  const inFlight = useRef(0);
  const team = session.teams.find((t) => t.id === teamId);
  const viewer = team?.role === "viewer";
  const userHeader = { "X-Near-User": String(session.user.id) };
  useEffect(() => {
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    if (pending || error) window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [pending, error]);
  useEffect(() => {
    let disposed = false,
      retry = 0;
    const events = new EventSource(
      endpoint.replace("/workspace", "/events") + "&user=" + session.user.id,
    );
    function blocked() {
      return (
        inFlight.current > 0 ||
        document.querySelector("dialog,.dragging,.shield,[data-editing]")
      );
    }
    async function refresh() {
      if (disposed || failed.current) return;
      clearTimeout(retry);
      if (blocked()) {
        retry = window.setTimeout(refresh, 400);
        return;
      }
      const start = current.current.rev,
        changes = localChanges.current;
      try {
        const r = await fetch(endpoint, {
          headers: { ...userHeader, "If-None-Match": '"' + start + '"' },
        });
        if (r.status === 401 || r.status === 403) {
          denied();
          return;
        }
        if (r.status === 304) return;
        if (!r.ok) throw new Error();
        const next: Snapshot = await r.json();
        if (
          disposed ||
          next.rev <= current.current.rev ||
          next.workspaceId !== initial.workspaceId
        )
          return;
        if (changes !== localChanges.current || blocked()) {
          retry = window.setTimeout(refresh, 400);
          return;
        }
        current.current = next;
        setDb(next.data);
      } catch {
        if (!disposed) retry = window.setTimeout(refresh, 3000);
      }
    }
    events.addEventListener("inbox", (e) => setSeen(JSON.parse(e.data)));
    events.onmessage = (e) => {
      const state = JSON.parse(e.data);
      if (team && state.role !== team.role) {
        location.reload();
        return;
      }
      setOnline(state.online);
      setConnected(true);
      if (state.rev > current.current.rev) void refresh();
    };
    events.addEventListener("revoked", () => {
      events.close();
      denied();
    });
    events.onerror = () => {
      setConnected(false);
      void refresh();
    };
    window.addEventListener("near:refresh", refresh);
    return () => {
      disposed = true;
      events.close();
      clearTimeout(retry);
      window.removeEventListener("near:refresh", refresh);
    };
  }, []);
  function update(next: Workspace) {
    if (viewer || failed.current) return;
    const base = db;
    const sequence = ++localChanges.current;
    setDb(next);
    setPending(++inFlight.current);
    queue.current = queue.current.then(async () => {
      try {
        if (failed.current) return;
        let snapshot = current.current;
        let data = next;
        const conflict = "This workspace changed in another tab or session.";
        for (let attempt = 0; attempt < 2; attempt++) {
          if (
            (team || snapshot.data.rules?.length) &&
            !equal(snapshot.data, base)
          ) {
            const merged = rebase(base, next, snapshot.data);
            if (!merged) throw new Error(conflict);
            data = merged;
          }
          const r = await fetch(endpoint, {
            method: "PUT",
            headers: { ...userHeader, "Content-Type": "application/json" },
            body: JSON.stringify({
              rev: snapshot.rev,
              data,
              workspaceId: initial.workspaceId,
            }),
          });
          if (r.status === 401 || r.status === 403) {
            denied();
            return;
          }
          if (r.status === 409 && team && attempt === 0) {
            const fresh = await fetch(endpoint, { headers: userHeader });
            if (!fresh.ok) throw new Error(conflict);
            snapshot = await fresh.json();
            continue;
          }
          if (!r.ok)
            throw new Error(
              r.status === 409 ? conflict : "Could not save changes.",
            );
          const saved = await r.json();
          current.current = { ...snapshot, rev: saved.rev, data: saved.data };
          if (sequence === localChanges.current) setDb(saved.data);
          return;
        }
      } catch (e) {
        failed.current = true;
        setError(e instanceof Error ? e.message : "Saving failed.");
      } finally {
        setPending(--inFlight.current);
      }
    });
  }
  return (
    <Access.Provider value={{ session, team, online, viewer, connected }}>
      <Asker />
      <App db={db} update={update} seen={seen} setSeen={setSeen} />
      {error ? (
        <div className="error">
          <strong>{error}</strong> Changes are unsaved.
          <a
            download="near-backup.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(db))
            }
          >
            Export copy
          </a>
          <button onClick={() => location.reload()}>Reload saved data</button>
        </div>
      ) : pending > 0 ? (
        <span className="saving">Saving…</span>
      ) : null}
    </Access.Provider>
  );
}
async function boot() {
  const response = await fetch("/api/session");
  if (!response.ok) throw new Error();
  const session = await response.json();
  if (!session.user) {
    root.render(<SignIn first={session.first} cloud={session.cloud} />);
    return;
  }
  const code = inviteCode();
  if (code) {
    history.replaceState(null, "", location.pathname + location.search);
    // The question needs its window on the page first.
    flushSync(() => root.render(<Asker />));
    if (
      await ask({
        title: "Join this team?",
        text: "You will join as " + session.user.name + ".",
        action: "Join team",
        cancel: "Not now",
      })
    )
      try {
        const { team } = await post(
          "teams",
          { action: "join", code },
          session.user.id,
        );
        location.replace(teamUrl(team));
        return;
      } catch (e) {
        await ask({
          title: "Could not join the team",
          text: e instanceof Error ? e.message : undefined,
          action: "Continue",
          cancel: "Close",
        });
      }
  }
  const start = session.cloud && landing(session);
  if (start) {
    location.replace(start);
    return;
  }
  const r = await fetch(endpoint, {
    headers: { "X-Near-User": String(session.user.id) },
  });
  if (r.status === 401 || r.status === 403) {
    denied();
    return;
  }
  if (!r.ok) throw new Error();
  if (globalThis.sessionStorage?.getItem("near.arriving")) {
    sessionStorage.removeItem("near.arriving");
    document.documentElement.classList.add("arriving");
    setTimeout(
      () => document.documentElement.classList.remove("arriving"),
      1200,
    );
  }
  if (session.cloud) rememberSpace(session.user.id);
  applyTheme(session.user.id);
  root.render(<Root initial={await r.json()} session={session} />);
}
// A link opened in this same tab only changes the part after the #.
addEventListener("hashchange", () => {
  if (inviteCode()) location.reload();
});
boot().catch(() =>
  root.render(
    <div className="error">
      Could not load the workspace.{" "}
      <button onClick={() => location.reload()}>Retry</button>
    </div>,
  ),
);
