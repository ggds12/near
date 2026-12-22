import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Archive,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Link2,
  MessageSquare,
  Plus,
  X,
} from "lucide-react";
import { useAccess } from "./Accounts";
import {
  Avatar,
  DateField,
  Extras,
  Property,
  Status,
  TeamIcon,
} from "./components";
import { ExtraProperties } from "./Editors";
import { GitHubLinks } from "./Integrations";
import { play } from "./motion";
import { modKey } from "./platform";

import {
  blockersOf,
  dateLabel,
  endpoint,
  personal,
  today,
  type Field,
  type Issue,
  type Workspace,
} from "./workspace";
import { Comment, CommentText, Description, Shown, useFiles } from "./Writing";

// Changes save as they are made, so there is no separate save step.
export function IssuePage({
  db,
  item,
  save,
  close,
  open,
  create,
  position,
  step,
  actions,
  lead,
  remove,
}: {
  db: Workspace;
  item: Issue;
  save: (i: Issue) => boolean;
  close: () => void;
  open: (i: Issue) => void;
  create: (v: Partial<Issue>) => void;
  position?: string;
  step?: (by: number) => void;
  actions: ReactNode;
  lead: ReactNode;
  remove: () => void;
}) {
  const { viewer, team, session } = useAccess();
  const key = "comment-" + endpoint + "-" + item.id;
  const [title, setTitle] = useState<string | null>(null);
  const [note, setNote] = useState(sessionStorage.getItem(key) ?? "");
  const [copied, setCopied] = useState(false);
  const commit = (patch: Partial<Issue>) =>
    !viewer && save({ ...item, ...patch });
  const upload = useFiles(item.files, (files) => void commit({ files }));
  const finish = () => {
    if (title?.trim() && title.trim() !== item.title)
      commit({ title: title.trim() });
    setTitle(null);
  };
  // Leaving the page with the keyboard or the Back button must not drop a title.
  const pending = useRef(finish);
  pending.current = title === null ? () => {} : finish;
  useEffect(() => () => pending.current(), []);
  // Only what arrives while the page is open moves into the feed.
  const feed = useRef<HTMLDivElement>(null);
  const known = useRef(item.activity.length);
  useLayoutEffect(() => {
    if (item.activity.length > known.current)
      play(
        feed.current?.lastElementChild,
        { opacity: [0, 1], translate: ["0 12px", "0 0"] },
        { duration: 260 },
      );
    known.current = item.activity.length;
  }, [item.activity.length]);
  const blocks = db.issues.filter(
    (i) => !i.archived && blockersOf(i).includes(String(item.id)),
  );
  const copies = db.issues.filter((i) => i.duplicateOf === String(item.id));
  const original = db.issues.find((i) => String(i.id) === item.duplicateOf);
  const milestones =
    db.projects.find((p) => p.name === item.project)?.milestones ?? [];
  const linked = (title: string, rows: Issue[]) =>
    !!rows.length && (
      <div className="linked">
        <small>{title}</small>
        {rows.map((i) => (
          <button key={i.id} type="button" onClick={() => open(i)}>
            <Status value={i.status} />
            <span className="trim">
              NEA-{i.id} {i.title}
            </span>
          </button>
        ))}
      </div>
    );
  const children = db.issues.filter(
    (i) => !i.archived && i.parent === String(item.id),
  );
  const done = children.filter((i) => i.status === "Done").length;
  const parent = db.issues.find((i) => String(i.id) === item.parent);
  const [wrongDates, setWrongDates] = useState(false);
  function schedule(patch: { start?: string; due?: string }) {
    const { start, due } = { ...item, ...patch };
    const wrong = !!(start && due && start > due);
    setWrongDates(wrong);
    if (!wrong) commit(patch);
  }
  function write(text: string) {
    setNote(text);
    if (text) sessionStorage.setItem(key, text);
    else sessionStorage.removeItem(key);
  }
  function comment() {
    const text = note.trim();
    if (!text) return;
    if (
      commit({
        activity: [...item.activity, { text, comment: true, date: today() }],
      })
    )
      write("");
  }
  const prop = (f: Field) => (
    <Property
      key={f}
      db={db}
      f={f}
      issue={item}
      change={(v) =>
        commit({
          [f]: v,
          ...(f === "status" && ["Done", "Canceled"].includes(v)
            ? { triage: false }
            : {}),
        })
      }
    />
  );
  return (
    <section
      className="issue-page"
      aria-label={"NEA-" + item.id}
      data-editing={title !== null || undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && e.target instanceof HTMLElement) {
          const field = e.target.closest("input,textarea,select");
          if (!field) return;
          e.stopPropagation();
          (field as HTMLElement).blur();
        }
      }}
    >
      <div className="issue-bar">
        {lead}
        <TeamIcon icon={db.teamIcon} />
        <button className="crumb" onClick={close}>
          {team?.name ?? db.teamName ?? "Product"}
        </button>
        <ChevronRight size={13} />
        <span className="crumb-id">NEA-{item.id}</span>
        <span className="trim crumb-title">{item.title}</span>
        {actions}
        <span className="grow" />
        {position && <small>{position}</small>}
        {step && (
          <>
            <button aria-label="Previous issue" onClick={() => step(-1)}>
              <ChevronUp />
            </button>
            <button aria-label="Next issue" onClick={() => step(1)}>
              <ChevronDown />
            </button>
          </>
        )}
        <button
          aria-label="Copy issue link"
          title="Copy link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check /> : <Link2 />}
        </button>
        <button aria-label="Close issue" title="Close (Esc)" onClick={close}>
          <X />
        </button>
      </div>
      <div className="issue-body">
        <div className="issue-main">
          <div className="issue-column">
            {item.archived && (
              <div className="archived-note">
                <Archive />
                This issue is archived
                <span className="grow" />
                {!viewer && (
                  <>
                    <button onClick={() => commit({ archived: false })}>
                      Restore
                    </button>
                    <button className="danger" onClick={remove}>
                      Delete…
                    </button>
                  </>
                )}
              </div>
            )}
            <textarea
              rows={1}
              className="title-input"
              aria-label="Issue title"
              readOnly={viewer}
              value={title ?? item.title}
              onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
              onBlur={finish}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
            />
            {parent && (
              <button className="parent-link" onClick={() => open(parent)}>
                Sub-issue of <Status value={parent.status} />
                <span className="trim">
                  NEA-{parent.id} {parent.title}
                </span>
              </button>
            )}
            <Description
              value={item.description}
              change={(description) => void commit({ description })}
            />
            {upload.controls}
            {(db.requests ?? [])
              .filter((r) => r.issue === item.id)
              .map((r) => (
                <div key={r.id} className="request-note">
                  <strong>
                    {db.customers?.find((c) => c.id === r.customer)?.name}
                  </strong>{" "}
                  · {r.text}
                </div>
              ))}
            {(team || (personal && session.user.primary)) && (
              <GitHubLinks item={item} />
            )}
            <div className="sub-issues">
              {!!children.length && (
                <h4>
                  Sub-issues{" "}
                  <small>
                    {done}/{children.length}
                  </small>
                </h4>
              )}
              {children.map((i) => (
                <button className="child" key={i.id} onClick={() => open(i)}>
                  <Status value={i.status} />
                  <span className="muted">NEA-{i.id}</span>
                  <span className="trim">{i.title}</span>
                  <span className="grow" />
                  {i.assignee && <Avatar db={db} name={i.assignee} />}
                </button>
              ))}
              {!viewer && (
                <button
                  className="add-row"
                  onClick={() =>
                    create({ parent: String(item.id), project: item.project })
                  }
                >
                  <Plus />
                  Add sub-issue
                </button>
              )}
            </div>
            <hr />
            <h4>Activity</h4>
            <div className="feed" ref={feed}>
              <div className="activity">
                <Avatar db={db} name={item.creator || db.people[0].name} />
                <span>
                  {item.creator && <strong>{item.creator} </strong>}
                  {item.creator ? "created the issue" : "Issue created"} ·{" "}
                  {dateLabel(item.created)}
                </span>
              </div>
              {item.activity.map((a, j) =>
                a.comment ? (
                  <div
                    className={
                      "activity comment-card" + (a.reply ? " reply" : "")
                    }
                    key={j}
                  >
                    <div>
                      {a.author ? (
                        <Avatar db={db} name={a.author} />
                      ) : (
                        <MessageSquare size={14} />
                      )}
                      {a.author && <strong>{a.author}</strong>}
                      <small>{dateLabel(a.date)}</small>
                    </div>
                    {a.text && (
                      <CommentText value={a.text} people={db.people} />
                    )}
                    {!!a.files?.length && <Shown files={a.files} />}
                  </div>
                ) : (
                  <div className="activity" key={j}>
                    <i className="feed-dot" />
                    <span>
                      {a.author && <strong>{a.author} </strong>}
                      {a.text} · {dateLabel(a.date)}
                    </span>
                  </div>
                ),
              )}
            </div>
            {!viewer && (
              <form
                className="new-comment"
                onSubmit={(e) => {
                  e.preventDefault();
                  comment();
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    comment();
                  }
                }}
              >
                <Comment people={db.people} value={note} change={write} />
                <button
                  className="send"
                  aria-label="Send comment"
                  title={"Comment (" + modKey + " Enter)"}
                  disabled={!note.trim()}
                >
                  <ArrowUp size={15} />
                </button>
              </form>
            )}
          </div>
        </div>
        <fieldset className="properties" disabled={viewer}>
          <div className="prop-card bare">
            <h4>Properties</h4>
            {(["status", "priority", "assignee", "cycle"] as const).map(prop)}
          </div>
          <div className="prop-card bare">
            <h4>Label</h4>
            {prop("label")}
            <Extras db={db} issue={item} f="label" change={commit} />
          </div>
          <div className="prop-card bare">
            <h4>Project</h4>
            {prop("project")}
            {!!milestones.length && (
              <label className="property">
                <span>Milestone</span>
                <span className="property-value">
                  <i className="diamond" />
                  <span className="trim">
                    {item.milestone || "Set milestone"}
                  </span>
                  <select
                    aria-label="Milestone"
                    value={item.milestone ?? ""}
                    onChange={(e) =>
                      commit({ milestone: e.target.value || undefined })
                    }
                  >
                    <option value="">None</option>
                    {milestones.map((m) => (
                      <option key={m.name}>{m.name}</option>
                    ))}
                  </select>
                </span>
              </label>
            )}
          </div>
          <div className="prop-card">
            <h4>Dates</h4>
            <DateField
              label="Start date"
              value={item.start ?? ""}
              change={(start) => schedule({ start })}
            />
            <DateField
              label="Due date"
              value={item.due}
              change={(due) => schedule({ due })}
            />
            {wrongDates && (
              <p role="alert">The start must be on or before the due date.</p>
            )}
          </div>
          <div className="prop-card">
            <h4>Relations</h4>
            {(["parent", "blockedBy"] as const).map(prop)}
            <Extras db={db} issue={item} f="blockedBy" change={commit} />
            {linked("Blocks", blocks)}
            {linked("Duplicate of", original ? [original] : [])}
            {linked("Duplicated by", copies)}
          </div>
          <div className="prop-card">
            <h4>More</h4>
            <ExtraProperties
              draft={item}
              item={item}
              policy={db.policy}
              set={(next) => save(next)}
            />
          </div>
        </fieldset>
      </div>
    </section>
  );
}
