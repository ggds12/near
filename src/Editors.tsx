import { Writing, useFiles } from "./Writing";
import { slaInfo, defaults, type Attachment, type Policy } from "./operations";
import { useState } from "react";
import { Box, ChevronRight, Ellipsis, Plus, X } from "lucide-react";
import {
  type Workspace,
  type Issue,
  type Link,
  type Milestone,
  hasLoop,
  projectStatuses,
  today,
} from "./workspace";
import { LinkEditor, validLinks } from "./LinkEditor";
import { DateField, Modal, Heading, Property, TeamIcon } from "./components";
import { IconPicker } from "./IconPicker";
import { ask } from "./Ask";

import { frequencies, nextDate, type Frequency } from "./planning";
import { useAccess } from "./Accounts";
export function ExtraProperties({
  draft,
  item,
  set,
  policy,
}: {
  draft: Issue;
  item: Issue;
  set: (next: Issue) => void;
  policy?: Policy;
}) {
  return (
    <>
      <label className="property">
        <span>Triage</span>
        <input
          type="checkbox"
          aria-label="Send to triage"
          checked={!!draft.triage}
          disabled={["Done", "Canceled"].includes(draft.status)}
          onChange={(e) =>
            set({
              ...draft,
              triage: e.target.checked,
              trackSla: e.target.checked || draft.trackSla,
            })
          }
        />
      </label>
      <label className="property">
        <span>Track SLA</span>
        <input
          type="checkbox"
          aria-label="Track SLA"
          disabled={draft.triage}
          checked={!!draft.trackSla || !!draft.triage}
          onChange={(e) => set({ ...draft, trackSla: e.target.checked })}
        />
      </label>
      {draft.trackSla && (
        <small className="repeat-note">
          {draft.sla && draft.priority === item.priority
            ? slaInfo(draft)?.label +
              " · " +
              new Date(slaInfo(draft)!.deadline).toLocaleString()
            : "Resolution within " +
              (policy ?? defaults).hours[draft.priority] +
              "h"}
        </small>
      )}
      <label className="property">
        <span>Repeat</span>
        <select
          className="repeat-choice"
          aria-label="Repeat"
          value={draft.repeat?.frequency || ""}
          onChange={(e) => {
            const frequency = e.target.value as Frequency;
            const date = draft.due && draft.due > today() ? draft.due : today();
            set({
              ...draft,
              repeat: frequency
                ? {
                    frequency,
                    next: nextDate(date, frequency),
                    anchor: Number(date.slice(-2)),
                  }
                : undefined,
            });
          }}
        >
          <option value="">Does not repeat</option>
          {frequencies.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      {draft.repeat && (
        <>
          <DateField
            label="Next due"
            required
            min={draft.repeat.next === item.repeat?.next ? undefined : today(1)}
            max="9998-12-31"
            value={draft.repeat.next}
            change={(next) =>
              set({
                ...draft,
                repeat: {
                  ...draft.repeat!,
                  next,
                  anchor: Number(next.slice(-2)),
                },
              })
            }
          />
          <small className="repeat-note">
            {draft.status === "Canceled" || draft.archived
              ? "Paused while canceled or archived."
              : "A new Todo is created on each due date, even if this issue is done."}
          </small>
        </>
      )}
      {draft.external && (
        <small className="repeat-note">
          Imported from Linear {draft.external}
        </small>
      )}
      {draft.source && (
        <small className="repeat-note">Occurrence of NEA-{draft.source}</small>
      )}
    </>
  );
}
export function IssueEditor({
  db,
  item,
  save,
  close,
  again,
}: {
  db: Workspace;
  item: Issue;
  save: (i: Issue) => boolean;
  close: () => void;
  again: (i: Issue) => void;
}) {
  const { team } = useAccess();
  const [draft, set] = useState(item);
  const upload = useFiles(item.files);
  const [more, setMore] = useState(false);
  const [another, setAnother] = useState(false);
  const invalid = hasLoop(db.issues, draft);
  const invalidDates = !!(draft.start && draft.due && draft.start > draft.due);
  const canSave =
    !upload.busy &&
    !!draft.title.trim() &&
    !invalid &&
    !invalidDates &&
    (!draft.repeat ||
      (draft.repeat.next > today() && draft.repeat.next < "9999-01-01"));
  function submit() {
    const i = { ...draft, files: upload.files, title: draft.title.trim() };
    if (!canSave || !save(i)) return;
    if (another) again(i);
    else close();
  }
  async function cancel() {
    if (
      (JSON.stringify(item) === JSON.stringify(draft) &&
        upload.files === item.files) ||
      (await ask({
        title: "Discard this draft?",
        text: "What you wrote will be lost.",
        action: "Discard",
        cancel: "Keep editing",
        danger: true,
      }))
    )
      close();
  }
  return (
    <Modal name="New issue" style="composer" onClose={cancel}>
      <Heading
        name={
          <>
            <span className="crumb-team">
              <TeamIcon icon={db.teamIcon} />
              {team?.name ?? db.teamName ?? "Product"}
            </span>
            <ChevronRight size={13} /> New issue
          </>
        }
        close={cancel}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
      >
        <div className="compose-text">
          <input
            className="title-input"
            autoFocus
            required
            placeholder="Issue title"
            aria-label="Issue title"
            value={draft.title}
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
          <Writing
            label="Description"
            value={draft.description}
            change={(v) => set({ ...draft, description: v })}
          />
        </div>
        <div className="pills">
          {(
            [
              "status",
              "priority",
              "assignee",
              "label",
              "project",
              "cycle",
              "due",
            ] as const
          ).map((f) => (
            <Property
              key={f}
              db={db}
              f={f}
              issue={draft}
              change={(v) => set({ ...draft, [f]: v })}
            />
          ))}
          <button
            type="button"
            className="pill-more"
            aria-label="More properties"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            <Ellipsis />
          </button>
        </div>
        {more && (
          <div className="compose-extra">
            <DateField
              label="Start date"
              value={draft.start ?? ""}
              change={(start) => set({ ...draft, start })}
            />
            {(["parent", "blockedBy"] as const).map((f) => (
              <Property
                key={f}
                db={db}
                f={f}
                issue={draft}
                change={(v) => set({ ...draft, [f]: v })}
              />
            ))}
            <ExtraProperties
              draft={draft}
              item={item}
              set={set}
              policy={db.policy}
            />
          </div>
        )}
        {(invalid || invalidDates) && (
          <p role="alert" className="compose-alert">
            {invalid
              ? "Choose a different issue to avoid a circular dependency."
              : "The start must be on or before the due date."}
          </p>
        )}
        <footer>
          {upload.controls}
          <span className="grow" />
          <label className="switch">
            <input
              type="checkbox"
              checked={another}
              onChange={(e) => setAnother(e.target.checked)}
            />
            Create more
          </label>
          <button disabled={!canSave} type="submit" className="primary">
            Create issue
          </button>
        </footer>
      </form>
    </Modal>
  );
}
export type RecordKind =
  "Projects" | "Initiatives" | "Documents" | "Cycles" | "Labels" | "Members";
export function RecordEditor({
  db,
  name,
  kind,
  update,
  close,
}: {
  db: Workspace;
  name: string;
  kind: RecordKind;
  update: (next: Workspace) => void;
  close: () => void;
}) {
  const { viewer } = useAccess();
  const key = (
    {
      Projects: "projects",
      Initiatives: "initiatives",
      Cycles: "cycles",
      Members: "people",
      Labels: "labels",
      Documents: "documents",
    } as const
  )[kind];
  const original = db[key].find((x) => x.name === name);
  const [data, setData] = useState({
    name: "",
    description: "",
    startDate: "",
    targetDate: "",
    start: today(),
    end: today(13),
    files: undefined as Attachment[] | undefined,
    body: "",
    project: "",
    color: "#9473ff",
    initiative: "",
    icon: undefined as string | undefined,
    content: undefined as string | undefined,
    status: undefined as string | undefined,
    lead: undefined as string | undefined,
    owner: undefined as string | undefined,
    members: undefined as string[] | undefined,
    links: undefined as Link[] | undefined,
    ...original,
    // `from` follows a milestone while it is renamed.
    milestones: (original && "milestones" in original
      ? (original.milestones ?? [])
      : []
    ).map((m) => ({ ...m, from: m.name })) as (Milestone & { from?: string })[],
  });
  const upload = useFiles(data.files);
  const singular =
    kind === "Members" ? "member" : kind.slice(0, -1).toLowerCase();
  const heading = (viewer ? "View " : name ? "Edit " : "New ") + singular;
  const n = data.name.trim();
  const duplicate = db[key].some(
    (x) => x.name !== name && x.name.toLowerCase() === n.toLowerCase(),
  );
  function save() {
    if (viewer || upload.busy || !n || duplicate) return;
    const next = structuredClone(db);
    const steps = data.milestones
      .map((m) => ({ ...m, name: m.name.trim() }))
      .filter(
        (m, at, all) =>
          m.name && all.findIndex((o) => o.name === m.name) === at,
      );
    const value = {
      ...data,
      files: upload.files,
      name: n,
      icon: data.icon?.trim() || undefined,
      links: data.links && validLinks(data.links),
      milestones: steps.length ? steps.map(({ from, ...m }) => m) : undefined,
    };
    if (key === "projects" && name)
      for (const i of next.issues)
        if (i.project === name && i.milestone)
          i.milestone = steps.find((m) => m.from === i.milestone)?.name;
    const items = next[key];
    if (name)
      Object.assign(
        items.find((x) => x.name === name)!,
        value,
      );
    else items.push(value);
    if (name && n !== name) {
      const f = (
        {
          projects: "project",
          cycles: "cycle",
          people: "assignee",
          labels: "label",
          documents: null,
          initiatives: null,
        } as const
      )[key];
      if (f) {
        for (const p of next.presets ?? []) {
          if (f === "project" && p.project === name) p.project = n;
          if (f === "assignee" && p.person === name) p.person = n;
        }
        for (const r of next.rules ?? []) {
          if (f === "project" && r.project === name) r.project = n;
          if (r.action === f && r.value === name) r.value = n;
          if (r.event === f && r.match === name) r.match = n;
        }
        for (const i of next.issues) {
          if (i[f] === name) i[f] = n;
          if (f === "label")
            i.otherLabels = i.otherLabels?.map((l) => (l === name ? n : l));
        }
        for (const t of next.templates ?? []) {
          if (f === "project" && t.project === name) t.project = n;
          if (f === "label")
            t.labels = t.labels?.map((l) => (l === name ? n : l));
        }
        if (f === "assignee") {
          for (const p of next.projects) {
            if (p.lead === name) p.lead = n;
            p.members = p.members?.map((m) => (m === name ? n : m));
          }
          for (const i of next.initiatives) if (i.owner === name) i.owner = n;
        }
        for (const v of next.views) if (v.filters[f] === name) v.filters[f] = n;
      }
      if (key === "projects") {
        next.favorites = next.favorites.map((x) => (x === name ? n : x));
        for (const d of next.documents) if (d.project === name) d.project = n;
      }
      if (key === "initiatives")
        for (const p of next.projects)
          if (p.initiative === name) p.initiative = n;
      if (key === "projects" || key === "cycles") {
        const prefix = key === "projects" ? "project:" : "cycle:";
        for (const v of next.views)
          if (v.scope === prefix + name) v.scope = prefix + n;
      }
    }
    update(next);
    close();
  }
  return (
    <Modal
      name={heading}
      onClose={close}
      style={key === "documents" ? "doc" : ""}
    >
      <Heading name={heading} close={close} />
      <form
        className="pad"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <fieldset className="record-form" disabled={viewer}>
          <input
            autoFocus
            placeholder="Name"
            aria-label="Name"
            required
            value={data.name}
            onChange={(e) => setData({ ...data, name: e.target.value })}
          />
          {duplicate && <small>Name already in use</small>}
          {["projects", "initiatives"].includes(key) && (
            <textarea
              aria-label="Description"
              placeholder="Description"
              value={data.description}
              onChange={(e) =>
                setData({ ...data, description: e.target.value })
              }
            />
          )}
          {key === "projects" && (
            <label>
              Initiative
              <select
                value={data.initiative}
                onChange={(e) =>
                  setData({ ...data, initiative: e.target.value })
                }
              >
                <option value="">None</option>
                {db.initiatives.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </select>
            </label>
          )}
          {["projects", "documents"].includes(key) && (
            <div className="icon-field">
              Icon
              <IconPicker
                label="Change icon"
                value={data.icon}
                fallback={<Box />}
                change={(icon) => setData({ ...data, icon })}
              />
            </div>
          )}
          {key === "projects" && (
            <>
              <label>
                Status
                <select
                  aria-label="Project status"
                  value={data.status ?? ""}
                  onChange={(e) =>
                    setData({ ...data, status: e.target.value || undefined })
                  }
                >
                  <option value="">None</option>
                  {projectStatuses.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Lead
                <select
                  aria-label="Lead"
                  value={data.lead ?? ""}
                  onChange={(e) =>
                    setData({ ...data, lead: e.target.value || undefined })
                  }
                >
                  <option value="">None</option>
                  {db.people.map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Start date
                <input
                  type="date"
                  value={data.startDate}
                  onChange={(e) =>
                    setData({ ...data, startDate: e.target.value })
                  }
                />
              </label>
              <label>
                Target date
                <input
                  type="date"
                  min={data.startDate || undefined}
                  value={data.targetDate}
                  onChange={(e) =>
                    setData({ ...data, targetDate: e.target.value })
                  }
                />
              </label>
              <div className="rows-editor">
                <span>Milestones</span>
                {data.milestones.map((m, at) => (
                  <div key={at}>
                    <input
                      aria-label={"Milestone " + (at + 1)}
                      placeholder="Milestone"
                      value={m.name}
                      onChange={(e) =>
                        setData({
                          ...data,
                          milestones: data.milestones.map((o, j) =>
                            j === at ? { ...o, name: e.target.value } : o,
                          ),
                        })
                      }
                    />
                    <input
                      type="date"
                      aria-label={"Milestone " + (at + 1) + " date"}
                      value={m.date}
                      onChange={(e) =>
                        setData({
                          ...data,
                          milestones: data.milestones.map((o, j) =>
                            j === at ? { ...o, date: e.target.value } : o,
                          ),
                        })
                      }
                    />
                    <button
                      type="button"
                      aria-label={"Remove milestone " + (at + 1)}
                      onClick={() =>
                        setData({
                          ...data,
                          milestones: data.milestones.filter(
                            (_, j) => j !== at,
                          ),
                        })
                      }
                    >
                      <X />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setData({
                      ...data,
                      milestones: [...data.milestones, { name: "", date: "" }],
                    })
                  }
                >
                  <Plus />
                  Add milestone
                </button>
              </div>
              <LinkEditor
                links={data.links ?? []}
                change={(links) => setData({ ...data, links })}
              />
              <label className="tall">
                Details
                <textarea
                  aria-label="Details"
                  placeholder="Write with Markdown…"
                  value={data.content ?? ""}
                  onChange={(e) =>
                    setData({ ...data, content: e.target.value || undefined })
                  }
                />
              </label>
            </>
          )}
          {key === "initiatives" && (
            <label>
              Target date
              <input
                type="date"
                value={data.targetDate}
                onChange={(e) =>
                  setData({ ...data, targetDate: e.target.value })
                }
              />
            </label>
          )}
          {key === "initiatives" &&
            name &&
            db.projects
              .filter((p) => p.initiative === name)
              .map((p) => <small key={p.name}>{p.name}</small>)}
          {key === "documents" && (
            <>
              <label>
                Project
                <select
                  value={data.project}
                  onChange={(e) =>
                    setData({ ...data, project: e.target.value })
                  }
                >
                  <option value="">None</option>
                  {db.projects.map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
                </select>
              </label>
              <Writing
                label="Document"
                value={data.body}
                change={(v) => setData({ ...data, body: v })}
              />
              {upload.controls}
            </>
          )}
          {key === "cycles" && (
            <>
              <label>
                Start
                <input
                  required
                  type="date"
                  value={data.start}
                  onChange={(e) => setData({ ...data, start: e.target.value })}
                />
              </label>
              <label>
                End
                <input
                  required
                  type="date"
                  min={data.start}
                  value={data.end}
                  onChange={(e) => setData({ ...data, end: e.target.value })}
                />
              </label>
            </>
          )}
          {["labels", "projects"].includes(key) && (
            <label>
              Color
              <input
                type="color"
                value={data.color}
                onChange={(e) => setData({ ...data, color: e.target.value })}
              />
            </label>
          )}
          {key === "people" && (
            <small>Local profile only. No invitation will be sent.</small>
          )}
          <button
            className="primary"
            hidden={viewer}
            disabled={!n || duplicate || upload.busy}
          >
            Save {singular}
          </button>
        </fieldset>
      </form>
    </Modal>
  );
}
