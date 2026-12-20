import { useEffect, useState } from "react";
import { useAccess } from "./Accounts";
import { endpoint, type Issue, type Workspace } from "./workspace";

const kinds = [
  "Issue",
  "Project",
  "Document",
  "Customer",
  "Request",
  "Member",
  "Template",
  "Cycle",
  "Label",
  "View",
  "Rule",
  "Report",
  "Initiative",
  "Settings",
  "Access",
  "Integration",
];
type Entry = {
  id: number;
  rev: number | null;
  actor: string;
  at: number;
  kind: string;
  subject: string;
  detail: string;
};
export function History({
  db,
  edit,
}: {
  db: Workspace;
  edit: (i: Issue) => void;
}) {
  const { session } = useAccess();
  const [rows, setRows] = useState<Entry[]>([]);
  const [kind, setKind] = useState("");
  const [find, setFind] = useState("");
  const [state, setState] = useState<"loading" | "more" | "end" | "error">(
    "loading",
  );
  async function load(before: number, signal?: AbortSignal) {
    try {
      const r = await fetch(
        endpoint.replace("workspace", "history") +
          "&kind=" +
          kind +
          "&find=" +
          encodeURIComponent(find) +
          (before ? "&before=" + before : ""),
        { signal, headers: { "X-Near-User": String(session.user.id) } },
      );
      if (!r.ok) throw new Error();
      const next: Entry[] = await r.json();
      setRows((old) => (before ? [...old, ...next] : next));
      setState(next.length === 100 ? "more" : "end");
    } catch {
      if (!signal?.aborted) setState("error");
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    // Wait for typing and for the pending save to reach the server.
    const timer = setTimeout(() => load(0, controller.signal), 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, find, db]);
  let day = "";
  return (
    <div className="scroll planning ops">
      <div className="plan-content">
        <div className="op-title">
          <h2>History</h2>
          <span className="grow" />
          <input
            type="search"
            className="history-find"
            aria-label="Search history"
            placeholder="Search history…"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
          <select
            aria-label="History type"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">All changes</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <p>
          Who changed what in this workspace. NEAR keeps the latest 5,000
          entries. Entries cannot be edited here.
        </p>
        {rows.map((r) => {
          const date = new Date(r.at);
          const title = date.toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          });
          const heading = title !== day && <h3>{title}</h3>;
          day = title;
          const issue =
            r.kind === "Issue" &&
            db.issues.find((i) => r.subject.startsWith("NEA-" + i.id + " "));
          return (
            <div key={r.id}>
              {heading}
              <div className="plan-row history-row">
                <time dateTime={date.toISOString()}>
                  {date.toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                <span className="grow">
                  {issue ? (
                    <button
                      className="history-link"
                      onClick={() => edit(issue)}
                    >
                      {r.subject}
                    </button>
                  ) : (
                    <strong>{r.subject}</strong>
                  )}
                  <small>{r.detail}</small>
                </span>
                <small>
                  {r.actor} · {r.kind}
                </small>
              </div>
            </div>
          );
        })}
        {!rows.length && state !== "loading" && state !== "error" && (
          <div className="plan-empty">
            {kind || find
              ? "No changes match these filters."
              : "Changes made from now on will appear here."}
          </div>
        )}
        {state === "error" && <p role="alert">Could not load the history.</p>}
        {state === "more" && (
          <button className="display" onClick={() => load(rows.at(-1)!.id)}>
            Load older changes
          </button>
        )}
      </div>
    </div>
  );
}
