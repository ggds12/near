import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { useAccess } from "./Accounts";
import { IconPicker } from "./IconPicker";
import { LinkEditor, validLinks } from "./LinkEditor";
import { Avatar, Emoji, ProjectIcon, TeamIcon } from "./components";
import { CycleIcon, DocumentIcon } from "./Icons";
import { dateLabel, today, type Link, type Workspace } from "./workspace";

export function TeamHome({
  db,
  name,
  go,
  openDocument,
  openMembers,
  update,
}: {
  update: (db: Workspace) => void;
  db: Workspace;
  name: string;
  go: (page: string) => void;
  openDocument: (name: string) => void;
  openMembers: () => void;
}) {
  const { viewer } = useAccess();
  const [links, setLinks] = useState<Link[] | null>(null);
  const issues = db.issues.filter((i) => !i.archived && !i.triage);
  const cycle = db.cycles.find((c) => c.start <= today() && c.end >= today());
  const progress = (rows: typeof issues) =>
    rows.filter((i) => i.status === "Done").length + " / " + rows.length;
  return (
    <div className="scroll team-home">
      <div className="settings-column">
        <div className="team-cover">
          {viewer ? (
            <TeamIcon icon={db.teamIcon} />
          ) : (
            <IconPicker
              label="Change team icon"
              value={db.teamIcon}
              fallback={<TeamIcon />}
              change={(teamIcon) => update({ ...db, teamIcon })}
            />
          )}
        </div>
        <h2>{name}</h2>
        {db.about && <p>{db.about}</p>}
        <button className="home-members" onClick={openMembers}>
          {db.people.slice(0, 6).map((p) => (
            <Avatar key={p.name} db={db} name={p.name} />
          ))}
          {db.people.length} {db.people.length === 1 ? "member" : "members"}
        </button>
        {cycle && (
          <>
            <h3>Current cycle</h3>
            <button
              className="home-row"
              onClick={() => go("cycle:" + cycle.name)}
            >
              <CycleIcon />
              <span className="trim">{cycle.name}</span>
              <small>
                {dateLabel(cycle.start)} – {dateLabel(cycle.end)}
              </small>
              <span className="grow" />
              <small>
                {progress(issues.filter((i) => i.cycle === cycle.name))}
              </small>
            </button>
          </>
        )}
        <h3>Projects</h3>
        {db.projects.map((p) => (
          <button
            className="home-row"
            key={p.name}
            onClick={() => go("project:" + p.name)}
          >
            <ProjectIcon db={db} name={p.name} />
            <span className="trim">{p.name}</span>
            <span className="grow" />
            <small>
              {progress(issues.filter((i) => i.project === p.name))}
            </small>
          </button>
        ))}
        {!db.projects.length && <p>No projects yet</p>}
        <h3>Documents</h3>
        {db.documents.map((d) => (
          <button
            className="home-row"
            key={d.name}
            onClick={() => openDocument(d.name)}
          >
            {d.icon ? <Emoji value={d.icon} /> : <DocumentIcon />}
            <span className="trim">{d.name}</span>
            <span className="grow" />
            <small className="trim">{d.project}</small>
          </button>
        ))}
        {!db.documents.length && <p>No documents yet</p>}
        <h3>
          Links
          {!viewer && !links && (
            <button
              className="display"
              onClick={() => setLinks(db.links ?? [])}
            >
              Edit links
            </button>
          )}
        </h3>
        {links ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              update({ ...db, links: validLinks(links) });
              setLinks(null);
            }}
          >
            <LinkEditor links={links} change={setLinks} grouped />
            <button className="primary">Save links</button>
            <button type="button" onClick={() => setLinks(null)}>
              Cancel
            </button>
          </form>
        ) : (
          [...new Set((db.links ?? []).map((l) => l.group ?? ""))].map(
            (group) => (
              <div className="link-list" key={group}>
                {group && <small>{group}</small>}
                {db.links
                  ?.filter((l) => (l.group ?? "") === group)
                  .map((l) => (
                    <a
                      key={l.url}
                      href={l.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={13} />
                      {l.title}
                    </a>
                  ))}
              </div>
            ),
          )
        )}
        {!links && !db.links?.length && <p>No links yet</p>}
      </div>
    </div>
  );
}
