import { stage } from "./operations";
import { ask } from "./Ask";
import { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Layers,
  LockKeyhole,
  X,
} from "lucide-react";
import {
  type Issue,
  type Workspace,
  blockersOf,
  labelsOf,
  fieldTitle,
  today,
  statuses,
  dateLabel,
  priorities,
} from "./workspace";
import { Modal, Heading, Avatar, Status, Value } from "./components";
import { useAccess } from "./Accounts";
import {
  metrics,
  csv,
  shift,
  type Preset,
  widgets,
  type Widget,
  groupKeys as dimensions,
} from "./planning";

type Dimension = (typeof dimensions)[number];
type DateKey = "created" | "due" | "completedOn";
const colors = [
  "#edbd52",
  "#63c598",
  "#a9b0c0",
  "#777c8d",
  "#8281ea",
  "#5c6171",
];
function saveFile(name: string, rows: (string | number)[][]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function ProjectSelect({
  db,
  value,
  change,
}: {
  db: Workspace;
  value: string;
  change: (v: string) => void;
}) {
  return (
    <select
      aria-label="Filter project"
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      <option value="">All projects</option>
      {db.projects.map((p) => (
        <option key={p.name}>{p.name}</option>
      ))}
    </select>
  );
}
type Props = {
  db: Workspace;
  report: boolean;
  edit: (i: Issue) => void;
  update: (db: Workspace) => void;
};
const num = (v: number | null, suffix = "") => (v === null ? "—" : v + suffix);
export function Insights({ db, report, edit, update }: Props) {
  const { viewer } = useAccess();
  const [shown, setShown] = useState<Widget[]>([...widgets]);
  const [config, setConfig] = useState(false);
  const [draftWidgets, setDraftWidgets] = useState<Widget[]>([]);
  const [presetId, setPresetId] = useState("");
  const [label, setLabel] = useState("");
  const presets = (db.presets ?? []).filter((p) => p.report === report);
  const selected = presets.find((p) => p.id === presetId);
  const kind = report ? "report" : "dashboard";
  const title = "Save " + kind;
  const [project, setProject] = useState("");
  const [person, setPerson] = useState("");
  const [group, setGroup] = useState<Dimension>("project");
  const [date, setDate] = useState<DateKey>("created");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [period, setPeriod] = useState(14);
  const [selection, setSelection] = useState<{
    title: string;
    ids: number[];
  } | null>(null);
  function loadPreset(id: string) {
    const p = presets.find((p) => p.id === id);
    setProject(p?.project || "");
    setPerson(p?.person || "");
    setPeriod(p?.period ?? 14);
    setShown(p?.widgets || [...widgets]);
    setGroup(p?.group ?? "project");
    setDate(p?.date ?? "created");
    setFrom(p?.from ?? "");
    setTo(p?.to ?? "");
    setSelection(null);
    setPresetId(p?.id ?? "");
  }
  function storePreset() {
    const preset: Preset = {
      id: selected?.id || crypto.randomUUID(),
      report,
      name: label.trim(),
      project,
      person,
      period,
      widgets: draftWidgets,
      group,
      date,
      from,
      to,
    };
    const previous = db.presets ?? [];
    update({
      ...db,
      presets: selected
        ? previous.map((p) => (p.id === selected.id ? preset : p))
        : [...previous, preset],
    });
    setShown(draftWidgets);
    setPresetId(preset.id);
    setConfig(false);
  }
  const now = today();
  const all = db.issues.filter((i) => !i.archived && !i.triage);
  const issues = all.filter(
    (i) =>
      (!project || i.project === project) &&
      (!person || i.assignee === person) &&
      (!report ||
        (!from && !to) ||
        (i[date] && (!from || i[date]! >= from) && (!to || i[date]! <= to))),
  );
  const m = metrics(issues, all, now);
  const days = Array.from({ length: period }, (_, i) => {
    const key = shift(now, i - period + 1);
    return {
      key,
      created: issues.filter((x) => x.created === key),
      completed: issues.filter(
        (x) => x.completedOn === key && x.status === "Done",
      ),
    };
  });
  const max = Math.max(
    1,
    ...days.flatMap((d) => [d.created.length, d.completed.length]),
  );
  const filtered = selection
    ? issues.filter((i) => selection.ids.includes(i.id))
    : issues;
  function inspect(title: string, items: Issue[]) {
    setSelection({ title, ids: items.map((i) => i.id) });
    requestAnimationFrame(() =>
      document
        .getElementById("issue-breakdown")
        ?.scrollIntoView({ block: "start", behavior: "smooth" }),
    );
  }
  const groups = Array.from(new Set(issues.map((i) => i[group])))
    .map((name) => {
      const items = issues.filter((i) => i[group] === name);
      const stats = metrics(items, all, now);
      const { lead, withDue, onTime } = stats;
      const values = [
        items.length,
        stats.open.length,
        stats.done.length,
        stats.overdue.length,
        stats.blocked.length,
        num(stats.percent, "%"),
        lead === null ? "—" : lead.toFixed(1),
        withDue.length
          ? Math.round((100 * onTime.length) / withDue.length) + "%"
          : "—",
      ];
      return { name, items, stats, values };
    })
    .sort((a, b) =>
      group === "priority"
        ? priorities.indexOf(a.name) - priorities.indexOf(b.name)
        : b.items.length - a.items.length,
    );
  const headings = [
    fieldTitle[group],
    "Total",
    "Open",
    "Done",
    "Late",
    "Blocked",
    "Progress",
    "Avg. days",
    "On time",
  ];
  function exportDetails() {
    saveFile("near-issues-" + now, [
      [
        "ID",
        "Title",
        "Status",
        "Priority",
        "Project",
        "Assignee",
        "Label",
        "Cycle",
        "Created",
        "Start",
        "Due",
        "Completed",
        "Blocked by",
      ],
      ...filtered.map((i) => [
        "NEA-" + i.id,
        i.title,
        i.status,
        i.priority,
        i.project,
        i.assignee,
        labelsOf(i).join(", "),
        i.cycle,
        i.created,
        i.start || "",
        i.due,
        i.completedOn || "",
        blockersOf(i)
          .map((b) => "NEA-" + b)
          .join(", "),
      ]),
    ]);
  }
  const cards = [
    { name: "Open", icon: <Layers />, items: m.open, color: "#b0adff" },
    {
      name: "Completed",
      icon: <CheckCircle2 />,
      items: m.done,
      color: "#70c9a6",
    },
    { name: "Overdue", icon: <Clock />, items: m.overdue, color: "#f19a78" },
    {
      name: "Blocked",
      icon: <LockKeyhole />,
      items: m.blocked,
      color: "#dfad67",
    },
  ];
  return (
    <div className="planning scroll">
      <div className="plan-tools">
        {!!presets.length && (
          <select
            value={selected?.id || ""}
            aria-label={"Saved " + kind}
            onChange={(e) => loadPreset(e.target.value)}
          >
            <option value="">Default {kind}</option>
            {presets.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <ProjectSelect
          db={db}
          value={project}
          change={(v) => {
            setProject(v);
            setSelection(null);
          }}
        />
        <select
          aria-label="Filter assignee"
          value={person}
          onChange={(e) => {
            setPerson(e.target.value);
            setSelection(null);
          }}
        >
          <option value="">All assignees</option>
          {db.people.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </select>
        <span className="grow" />
        {!viewer && (
          <button
            className="display"
            disabled={
              !!(report && from && to && from > to) ||
              (!selected && (db.presets?.length ?? 0) >= 100)
            }
            onClick={() => {
              setDraftWidgets(shown);
              setLabel(selected?.name || "");
              setConfig(true);
            }}
          >
            {title}
          </button>
        )}
        {report ? (
          <button
            className="display"
            disabled={!groups.length}
            onClick={() =>
              saveFile("near-" + group + "-" + now, [
                headings,
                ...groups.map((g) => [g.name || "None", ...g.values]),
              ])
            }
          >
            <Download size={14} />
            Export report
          </button>
        ) : (
          <small>
            {issues.length} issues · {dateLabel(now)}
          </small>
        )}
      </div>
      {config && !viewer && (
        <Modal name={title} onClose={() => setConfig(false)}>
          <Heading name={title} close={() => setConfig(false)} />
          <form
            className="pad rule-form"
            onSubmit={(e) => {
              e.preventDefault();
              storePreset();
            }}
          >
            <input
              aria-label="Preset name"
              placeholder="Name"
              maxLength={80}
              required
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <small>
              Save the current filters and settings for everyone in this
              workspace.
            </small>
            {!report && (
              <div className="preset-options">
                {widgets.map((w) => (
                  <label key={w}>
                    <input
                      type="checkbox"
                      checked={draftWidgets.includes(w)}
                      onChange={() =>
                        setDraftWidgets(
                          draftWidgets.includes(w)
                            ? draftWidgets.filter((v) => v !== w)
                            : [...draftWidgets, w],
                        )
                      }
                    />
                    {w}
                  </label>
                ))}
              </div>
            )}
            <button
              type="submit"
              className="primary"
              disabled={
                !label.trim() ||
                (!report && !draftWidgets.length) ||
                presets.some(
                  (p) =>
                    p.id !== presetId &&
                    p.name.toLowerCase() === label.trim().toLowerCase(),
                )
              }
            >
              {selected ? "Update" : "Save"}
            </button>
            {selected && (
              <button
                type="button"
                onClick={async () => {
                  if (
                    await ask({
                      title: "Delete this saved " + kind + "?",
                      action: "Delete " + kind,
                      danger: true,
                    })
                  ) {
                    update({
                      ...db,
                      presets: (db.presets ?? []).filter(
                        (p) => p.id !== presetId,
                      ),
                    });
                    loadPreset("");
                    setConfig(false);
                  }
                }}
              >
                Delete {kind}
              </button>
            )}
          </form>
        </Modal>
      )}
      <div className="plan-content insights">
        {report && (
          <div className="report-controls">
            <label>
              Group by
              <select
                aria-label="Report grouping"
                value={group}
                onChange={(e) => {
                  setGroup(e.target.value as Dimension);
                  setSelection(null);
                }}
              >
                {dimensions.map((f) => (
                  <option key={f} value={f}>
                    {fieldTitle[f]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date field
              <select
                aria-label="Date field"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value as DateKey);
                  setSelection(null);
                }}
              >
                <option value="created">Created</option>
                <option value="due">Due</option>
                <option value="completedOn">Completed</option>
              </select>
            </label>
            <label>
              From
              <input
                type="date"
                max={to || undefined}
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setSelection(null);
                }}
              />
            </label>
            <label>
              To
              <input
                type="date"
                min={from || undefined}
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setSelection(null);
                }}
              />
            </label>
            {(from || to) && (
              <button
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setSelection(null);
                }}
              >
                Clear dates
              </button>
            )}
          </div>
        )}
        {report && from && to && from > to && (
          <p role="alert">Choose an end date on or after the start.</p>
        )}
        {!report ? (
          <>
            {shown.includes("Totals") && (
              <div className="kpis">
                {cards.map((c) => (
                  <button key={c.name} onClick={() => inspect(c.name, c.items)}>
                    <span style={{ color: c.color }}>{c.icon}</span>
                    {c.name}
                    <strong>{c.items.length}</strong>
                  </button>
                ))}
              </div>
            )}
            <div className="chart-grid">
              {shown.includes("Activity") && (
                <section className="chart-box">
                  <div className="chart-heading">
                    <h3>Issue activity</h3>
                    <select
                      aria-label="Activity period"
                      value={period}
                      onChange={(e) => setPeriod(Number(e.target.value))}
                    >
                      {[7, 14, 30].map((v) => (
                        <option value={v} key={v}>
                          Last {v} days
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="chart-legend">
                    <i />
                    Created {days.reduce((n, d) => n + d.created.length, 0)}
                    <i />
                    Completed {days.reduce((n, d) => n + d.completed.length, 0)}
                  </div>
                  <div className="bar-area">
                    <div className="axis">
                      <span>{max}</span>
                      <span>0</span>
                    </div>
                    {days.map(({ key, created, completed }) => (
                      <button
                        className="bar-column"
                        key={key}
                        title={
                          dateLabel(key) +
                          " · " +
                          created.length +
                          " created, " +
                          completed.length +
                          " completed"
                        }
                        aria-label={
                          dateLabel(key) +
                          ": " +
                          created.length +
                          " created, " +
                          completed.length +
                          " completed"
                        }
                        onClick={() =>
                          inspect("Activity · " + dateLabel(key), [
                            ...created,
                            ...completed,
                          ])
                        }
                      >
                        <span
                          style={{ height: (100 * created.length) / max + "%" }}
                        />
                        <span
                          style={{
                            height: (100 * completed.length) / max + "%",
                          }}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="axis-labels">
                    <small>{dateLabel(days[0].key)}</small>
                    <small>{dateLabel(days[Math.floor(period / 2)].key)}</small>
                    <small>Today</small>
                  </div>
                </section>
              )}
              {shown.includes("Status") && (
                <section className="chart-box">
                  <div className="chart-heading">
                    <h3>Status</h3>
                    <strong>{num(m.percent, "%")} done</strong>
                  </div>
                  <div className="stacked">
                    {statuses.map((s, idx) => (
                      <i
                        key={s}
                        style={{
                          background: colors[idx],
                          flex: issues.filter((i) => i.status === s).length,
                        }}
                      />
                    ))}
                  </div>
                  {statuses.map((s) => {
                    const rows = issues.filter((i) => i.status === s);
                    return (
                      <button
                        className="status-line"
                        key={s}
                        onClick={() => inspect(stage(db, s), rows)}
                      >
                        <Status value={s} />
                        {stage(db, s)}
                        <span className="grow" />
                        {rows.length}
                      </button>
                    );
                  })}
                </section>
              )}
            </div>
            <div className="chart-grid even">
              {shown.includes("Projects") && (
                <section className="chart-box">
                  <h3>Project progress</h3>
                  {!db.projects.length && <p>No projects yet.</p>}
                  {db.projects
                    .filter((p) => !project || project === p.name)
                    .map((p) => {
                      const rows = issues.filter((i) => i.project === p.name);
                      const stats = metrics(rows, all, now);
                      return (
                        <button
                          key={p.name}
                          className="status-line"
                          onClick={() => inspect(p.name, rows)}
                        >
                          <Value db={db} field="project" value={p.name} />
                          <span className="grow" />
                          <progress value={stats.percent || 0} max={100} />
                          {num(stats.percent, "%")}
                        </button>
                      );
                    })}
                </section>
              )}
              {shown.includes("Workload") && (
                <section className="chart-box">
                  <h3>Open by assignee</h3>
                  {!m.open.length && <p>No open issues.</p>}
                  {Array.from(new Set(m.open.map((i) => i.assignee))).map(
                    (name) => {
                      const rows = m.open.filter((i) => i.assignee === name);
                      return (
                        <button
                          key={name}
                          className="status-line"
                          onClick={() => inspect(name || "Unassigned", rows)}
                        >
                          <Avatar db={db} name={name} />
                          <span className="trim">{name || "Unassigned"}</span>
                          <span className="grow" />
                          <progress value={rows.length} max={m.open.length} />
                          {rows.length}
                        </button>
                      );
                    },
                  )}
                </section>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="report-table">
              <table>
                <thead>
                  <tr>
                    {headings.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <tr key={g.name}>
                      <td>
                        <button
                          onClick={() => inspect(g.name || "None", g.items)}
                        >
                          {g.name ? (
                            <Value field={group} value={g.name} db={db} />
                          ) : (
                            "None"
                          )}
                        </button>
                      </td>
                      {g.values.map((v, idx) => (
                        <td key={idx}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!groups.length && (
              <div className="plan-empty">No issues match these filters.</div>
            )}
            <p>
              Average days runs from creation to completion. On time uses
              completed issues with a due date. Progress excludes canceled
              issues. Archived issues are excluded throughout.
            </p>
          </>
        )}
        {m.timed.length < m.done.length && (
          <small className="data-note">
            {m.done.length - m.timed.length} completed without a recorded date.
            Excluded from time-based metrics.
          </small>
        )}
        <div id="issue-breakdown">
          <div className="chart-heading">
            <h3>
              {selection?.title || "All issues"}{" "}
              <span className="muted">{filtered.length}</span>
            </h3>
            {selection && (
              <button onClick={() => setSelection(null)}>
                <X size={14} />
                Clear
              </button>
            )}
            <span className="grow" />
            <button
              className="display"
              disabled={!filtered.length}
              onClick={exportDetails}
            >
              <Download size={14} />
              Export issues
            </button>
          </div>
          {filtered.map((i) => (
            <button className="plan-row" key={i.id} onClick={() => edit(i)}>
              <Status value={i.status} />
              <small>NEA-{i.id}</small>
              <span className="grow trim">{i.title}</span>
              {i.due && (
                <small className={m.overdue.includes(i) ? "late" : ""}>
                  <CalendarDays size={13} />
                  {dateLabel(i.due)}
                </small>
              )}
              <Avatar name={i.assignee} db={db} />
            </button>
          ))}
          {!filtered.length && <p>No issues to show.</p>}
        </div>
      </div>
    </div>
  );
}
