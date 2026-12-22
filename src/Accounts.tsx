import { createContext, useContext, useEffect, useState } from "react";
import { Check, Copy, LogOut, Plus, Users, X, UserPlus } from "lucide-react";
import {
  post,
  inviteLink,
  type Session,
  type Team,
  type TeamInfo,
  teamId,
  teamUrl,
} from "./access";
import { ask } from "./Ask";
import { Heading, Modal, TeamIcon } from "./components";

export const Access = createContext<{
  session: Session;
  team?: Team;
  online: number[];
  connected: boolean;
  viewer: boolean;
}>(null!);
export const useAccess = () => useContext(Access);
export async function signOut() {
  try {
    await post("session", { action: "logout" });
    location.replace("/");
    return true;
  } catch {
    return false;
  }
}

function RoleOptions() {
  return (
    <>
      <option value="viewer">Viewer</option>
      <option value="editor">Editor</option>
      <option value="owner">Owner</option>
    </>
  );
}
export function Teams() {
  const { session, team, online } = useAccess();
  const [page, setPage] = useState(team ? "members" : "teams");
  const [info, setInfo] = useState<TeamInfo>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const owner = team?.role === "owner";
  async function load() {
    if (!team) return;
    try {
      const r = await fetch("/api/teams?team=" + team.id);
      if (!r.ok) throw new Error();
      setInfo(await r.json());
    } catch {
      setError("Unable to load members.");
    }
  }
  useEffect(() => {
    if (team) void load();
  }, [team, online.join(",")]);
  async function run(action: string, data: object) {
    setBusy(true);
    setError("");
    try {
      const result = await post(
        "teams",
        { team: teamId, action, ...data },
        session.user.id,
      );
      if (action === "create" || action === "join") {
        location.assign(teamUrl(result.team));
        return;
      }
      setCopied(false);
      setCode(result.code ? inviteLink(result.code) : "");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="scroll settings-page teams-modal">
      <div className="settings-column">
        <h2>Teams &amp; access</h2>
        <div className="tabs">
          {team && (
            <button
              className={page === "members" ? "active" : ""}
              onClick={() => setPage("members")}
            >
              Members
            </button>
          )}
          <button
            className={page === "teams" ? "active" : ""}
            onClick={() => setPage("teams")}
          >
            My teams
          </button>
          <button
            className={page === "create" ? "active" : ""}
            onClick={() => setPage("create")}
          >
            Create team
          </button>
          <button
            className={page === "join" ? "active" : ""}
            onClick={() => setPage("join")}
          >
            Join team
          </button>
        </div>
        {page === "teams" && (
          <>
            <h3>Your teams</h3>
            {!session.teams.length && (
              <p>
                Start a private team or join one with a one-time invitation
                code.
              </p>
            )}
            {session.teams.map((t) => (
              <a className="member-row" key={t.id} href={teamUrl(t.id)}>
                <TeamIcon icon={t.icon} />
                <span className="trim">{t.name}</span>
                <small>{t.role}</small>
                {team?.id === t.id && <Check />}
              </a>
            ))}
          </>
        )}
        {page === "members" && team && (
          <>
            <h3>{team.name}</h3>
            {info?.members.map((m) => (
              <div className="member-row" key={m.id}>
                <span className="initials">{m.name[0]}</span>
                <span className="trim">
                  {m.name}
                  {m.id === session.user.id ? " (you)" : ""}
                </span>
                {online.includes(m.id) && (
                  <i className="dot online-dot" title="Online" />
                )}
                <span className="grow" />
                {owner && m.id !== session.user.id ? (
                  <>
                    <select
                      disabled={busy}
                      aria-label={"Role for " + m.name}
                      value={m.role}
                      onChange={(e) =>
                        run("role", { member: m.id, role: e.target.value })
                      }
                    >
                      <RoleOptions />
                    </select>
                    <button
                      disabled={busy}
                      aria-label={"Remove " + m.name}
                      title="Remove from team"
                      onClick={async () => {
                        if (
                          await ask({
                            title: "Remove " + m.name + " from this team?",
                            text: "Their issues will stay, without an assignee.",
                            action: "Remove",
                            danger: true,
                          })
                        )
                          void run("remove", { member: m.id });
                      }}
                    >
                      <X />
                    </button>
                  </>
                ) : (
                  <small>{m.role}</small>
                )}
              </div>
            ))}
            <p>
              Owners manage access. Editors can change team content. Viewers can
              browse and search.
            </p>
            {owner && (
              <>
                <hr />
                <h4>Invite to this team</h4>
                <form
                  className="connector-actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run("invite", {
                      role: new FormData(e.currentTarget).get("role"),
                    });
                  }}
                >
                  <select name="role" aria-label="Invitation role">
                    <RoleOptions />
                  </select>
                  <button disabled={busy} className="primary">
                    <UserPlus />
                    Create invite
                  </button>
                </form>
                {code && (
                  <>
                    <div className="invite-copy">
                      <input
                        aria-label="Invitation link"
                        readOnly
                        value={code}
                        onFocus={(e) => e.target.select()}
                      />
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(code);
                            setCopied(true);
                          } catch {
                            setError("Select and copy the link manually.");
                          }
                        }}
                      >
                        {copied ? <Check /> : <Copy />}
                        {copied ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <small>
                      Share this link privately. It is shown once, works once
                      and expires in 24 hours. No email was sent.
                    </small>
                  </>
                )}
                {!!info?.invites.length && <h4>Pending invitations</h4>}
                {info?.invites.map((i) => (
                  <div key={i.id} className="member-row">
                    <small>
                      #{i.id} · {i.role} · expires{" "}
                      {new Date(i.expires).toLocaleString()}
                    </small>
                    <button
                      disabled={busy}
                      onClick={() => run("revoke", { invite: i.id })}
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </>
            )}
          </>
        )}
        {(page === "join" || page === "create") && (
          <form
            key={page}
            className="team-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(page, Object.fromEntries(new FormData(e.currentTarget)));
            }}
          >
            <h3>{page === "join" ? "Join a team" : "Create a private team"}</h3>
            <p>
              {page === "join"
                ? "Enter the code or link you received from the team owner."
                : "Only invited accounts can access this team. Your personal issues and integrations stay separate."}
            </p>
            {page === "join" ? (
              <input
                required
                autoFocus
                aria-label="Invitation code"
                placeholder="Invitation code or link"
                name="code"
                autoComplete="off"
              />
            ) : (
              <input
                required
                autoFocus
                maxLength={60}
                aria-label="Team name"
                placeholder="Team name"
                name="name"
              />
            )}
            <button className="primary" disabled={busy}>
              <Plus />
              {page === "join" ? "Join" : "Create"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
