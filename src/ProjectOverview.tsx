import { lazy, Suspense } from "react";
import { ExternalLink, SquarePen } from "lucide-react";
import { useAccess } from "./Accounts";
import { Avatar, Emoji, ProjectIcon, Status } from "./components";
import { IconPicker } from "./IconPicker";
import { DocumentIcon } from "./Icons";
import { dateLabel, type Issue, type Workspace } from "./workspace";
const MarkdownPreview = lazy(() => import("./MarkdownPreview"));

export function ProjectOverview({
  db,
  name,
  edit,
  update,
  openDocument,
  editProject,
}: {
  db: Workspace;
  name: string;
  edit: (i: Issue) => void;
  update: (db: Workspace) => void;
  openDocument: (name: string) => void;
  editProject: () => void;
}) {
  const { viewer } = useAccess();
  const project = db.projects.find((p) => p.name === name);
  if (!project) return null;
  const issues = db.issues.filter(
    (i) => !i.archived && !i.triage && i.project === name,
  );
  const documents = db.documents.filter((d) => d.project === name);
  const done = (rows: Issue[]) =>
    rows.filter((i) => i.status === "Done").length + " / " + rows.length;
  const facts = [
    ["Status", project.status],
    [
      "Lead",
      project.lead && (
        <>
          <Avatar db={db} name={project.lead} />
          {project.lead}
        </>
      ),
    ],
    ["Members", project.members?.join(", ")],
    ["Initiative", project.initiative],
    ["Start", dateLabel(project.startDate ?? "")],
    ["Target", dateLabel(project.targetDate ?? "")],
    ["Issues", done(issues)],
  ] as const;
  const loose = issues.filter((i) => !i.milestone);
  return (
    <div className="scroll team-home project-overview">
      <div className="settings-column">
        <div className="op-title">
          <h2>
            {viewer ? (
              <ProjectIcon db={db} name={name} />
            ) : (
              <IconPicker
                label="Change project icon"
                value={project.icon}
                fallback={<ProjectIcon db={db} name={name} />}
                change={(icon) =>
                  update({
                    ...db,
                    projects: db.projects.map((p) =>
                      p.name === name ? { ...p, icon } : p,
                    ),
                  })
                }
              />
            )}
            {name}
          </h2>
          <span className="grow" />
          {!viewer && (
            <button className="display" onClick={editProject}>
              <SquarePen size={14} />
              Edit project
            </button>
          )}
        </div>
        {project.description && <p>{project.description}</p>}
        <dl className="facts">
          {facts.map(
            ([title, value]) =>
              value && (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{value}</dd>
                </div>
              ),
          )}
        </dl>
        {!!project.links?.length && (
          <div className="link-list">
            {project.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                <ExternalLink size={13} />
                {l.title}
              </a>
            ))}
          </div>
        )}
        {!!project.milestones?.length && <h3>Milestones</h3>}
        {project.milestones?.map((m) => {
          const rows = issues.filter((i) => i.milestone === m.name);
          return (
            <details className="milestone" key={m.name}>
              <summary>
                <i className="diamond" />
                <strong className="trim">{m.name}</strong>
                <span className="grow" />
                <small>{dateLabel(m.date)}</small>
                <small>{done(rows)}</small>
              </summary>
              {m.description && <p>{m.description}</p>}
              {rows.map((i) => (
                <button className="child" key={i.id} onClick={() => edit(i)}>
                  <Status value={i.status} />
                  <span className="muted">NEA-{i.id}</span>
                  <span className="trim">{i.title}</span>
                  <span className="grow" />
                  {i.assignee && <Avatar db={db} name={i.assignee} />}
                </button>
              ))}
              {!rows.length && <p>No issues in this milestone</p>}
            </details>
          );
        })}
        {!!project.milestones?.length && !!loose.length && (
          <p>{loose.length} issues without a milestone</p>
        )}
        {!!documents.length && <h3>Documents</h3>}
        {documents.map((d) => (
          <button
            className="home-row"
            key={d.name}
            onClick={() => openDocument(d.name)}
          >
            {d.icon ? <Emoji value={d.icon} /> : <DocumentIcon />}
            <span className="trim">{d.name}</span>
          </button>
        ))}
        {project.content && (
          <div className="markdown project-content">
            <Suspense fallback="Loading…">
              <MarkdownPreview value={project.content} people={db.people} />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
}
