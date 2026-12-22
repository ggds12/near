import { useEffect, useState } from "react";
import {
  GitBranch,
  GitPullRequest,
  ExternalLink,
  RefreshCw,
  Unplug,
  Plug,
  Terminal,
  Copy,
  Check,
} from "lucide-react";
import { endpoint, personal, type Issue } from "./workspace";
import { ask } from "./Ask";

import { useAccess } from "./Accounts";
import { Channels } from "./Channels";
import { AccessKeys } from "./AccessKeys";
const api = endpoint.replace("workspace", "github");
type Info = {
  connection: null | {
    repo: string;
    account: string;
    synced: string;
    limited: boolean;
    changed: number;
    branches: number;
    pulls: number;
  };
  syncing: boolean;
  error: string;
};
export function Integrations() {
  const { session, team } = useAccess();
  const [info, setInfo] = useState<Info | null>(null);
  const [repo, setRepo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = info?.connection;
  const { primary } = session.user;
  const available = team ? true : personal && primary;
  const manage = team ? team.role === "owner" : primary;
  useEffect(() => {
    if (!available || busy) return;
    const controller = new AbortController();
    async function load() {
      try {
        const r = await fetch(api, { signal: controller.signal });
        if (!r.ok) throw new Error();
        setInfo(await r.json());
      } catch {
        if (!controller.signal.aborted)
          setError("Cannot reach the NEAR server.");
      }
    }
    void load();
    const timer = setInterval(load, 10000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [busy]);
  async function run(action: string) {
    if (
      action === "disconnect" &&
      !(await ask({
        title: "Disconnect GitHub?",
        text: "Syncing will stop and the GitHub links will be removed. Your issues, activity and statuses will stay.",
        action: "Disconnect",
        danger: true,
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, repo: repo.trim() }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "Sync failed");
      setInfo(body);
      window.dispatchEvent(new Event("near:refresh"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection failed");
    } finally {
      setBusy(false);
    }
  }
  const disabled = busy || !!info?.syncing;
  return (
    <div className="scroll settings-page integrations">
      <div className="settings-column">
        <h2>Integrations</h2>
        {personal && !primary ? (
          <p>
            {session.cloud
              ? "GitHub is available in your teams."
              : "GitHub and local MCP access are reserved for the original account on this Mac."}
          </p>
        ) : !available ? (
          <>
            <h3>Personal workspace</h3>
            <p>GitHub and MCP are available in your personal workspace.</p>
            <a className="primary" href="/#integrations">
              <Plug />
              Open personal integrations
            </a>
          </>
        ) : (
          <>
            <div className="connector-title">
              <GitBranch />
              <strong>GitHub</strong>
              <span className="grow" />
              {current && (
                <span className="connected">
                  <i className="dot" />
                  Read only
                </span>
              )}
            </div>
            {current ? (
              <>
                <a
                  className="repo"
                  href={"https://github.com/" + current.repo}
                  target="_blank"
                  rel="noreferrer"
                >
                  {current.repo}
                  <ExternalLink size={13} />
                </a>
                <small>
                  Signed in as {current.account} · {current.branches} branches ·{" "}
                  {current.pulls} pull requests
                </small>
                <small>
                  Last sync {new Date(current.synced).toLocaleString()} ·{" "}
                  {current.changed} issues moved
                </small>
                {current.limited && (
                  <p>
                    Showing up to 100 branches and 100 recently updated pull
                    requests.
                  </p>
                )}
              </>
            ) : (
              <p>
                {primary
                  ? "Connect a repository this NEAR server can access."
                  : "Only the original NEAR account can connect a repository."}{" "}
                NEAR reads branch names, latest commits and pull requests.
              </p>
            )}
            <p>
              Include an issue ID like <code>NEA-12</code> in a branch name or
              pull request title. NEAR checks every two minutes while the server
              is running.
            </p>
            <div className="sync-rules">
              <span>Branch or draft PR</span>
              <b>In Progress</b>
              <span>Ready for review</span>
              <b>In Review</b>
              <span>Changes requested</span>
              <b>In Progress</b>
              <span>Merged</span>
              <b>Done</b>
            </div>
            {(error || info?.error) && (
              <p role="alert">{error || info?.error}</p>
            )}
            {!manage ? null : current ? (
              <div className="connector-actions">
                <button disabled={disabled} onClick={() => run("disconnect")}>
                  <Unplug />
                  Disconnect
                </button>
                <button
                  className="primary"
                  disabled={disabled}
                  onClick={() => run("sync")}
                >
                  <RefreshCw />
                  {disabled ? "Syncing…" : "Sync now"}
                </button>
              </div>
            ) : !primary ? null : (
              <form
                className="connector-actions"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run("connect");
                }}
              >
                <input
                  aria-label="Repository"
                  required
                  placeholder="owner/repository"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={!info || disabled || !repo.trim()}
                >
                  {disabled ? "Connecting…" : "Connect"}
                </button>
              </form>
            )}
            {personal && !session.cloud && (
              <>
                <hr />
                <div className="connector-title">
                  <Terminal />
                  <strong>NEAR MCP</strong>
                  <span className="grow" />
                  <small>Local · stdio</small>
                </div>
                <p>
                  Agents can search issues, read documents, create projects,
                  post local comments and update tasks in this workspace. GitHub
                  writes are excluded.
                </p>
              </>
            )}
          </>
        )}
        {session.cloud && <AccessKeys />}
        {(personal || team) && (
          <>
            <hr />
            {team && team.role !== "owner" ? (
              <p>Only the team owner can manage Slack and Discord.</p>
            ) : (
              <Channels />
            )}
          </>
        )}
      </div>
    </div>
  );
}
export function GitHubLinks({ item }: { item: Issue }) {
  const [state, setState] = useState("");
  const branch =
    "feature/nea-" +
    item.id +
    "-" +
    (item.title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 55)
      .replace(/^-|-$/g, "") || "task");
  return (
    <div className="issue-github">
      <button
        type="button"
        title={branch}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(branch);
            setState("Copied");
            setTimeout(() => setState(""), 2000);
          } catch {
            setState(branch);
          }
        }}
      >
        <GitBranch />
        <span className="trim">{state || "Copy branch name"}</span>
        {state === "Copied" ? <Check size={13} /> : <Copy size={13} />}
      </button>
      {item.github?.links.map((link) => (
        <a
          key={link.path + link.label}
          title={link.label}
          target="_blank"
          rel="noreferrer"
          href={"https://github.com/" + item.github!.repo + "/" + link.path}
        >
          <GitPullRequest size={14} />
          <span className="trim">{link.label}</span>
          <ExternalLink size={12} />
        </a>
      ))}
    </div>
  );
}
