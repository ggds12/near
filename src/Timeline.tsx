import { stage } from "./operations";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, CalendarDays } from "lucide-react";
import {
  type Workspace,
  type Issue,
  today,
  dateLabel,
  statuses,
} from "./workspace";
import { metrics, distance, shift } from "./planning";
import { ProjectIcon, Status } from "./components";
import { ProjectSelect } from "./Insights";
import { useAccess } from "./Accounts";

type Entry = {
  key: string;
  name: string;
  start: string;
  end: string;
  color: string;
  issue?: Issue;
  open: () => void;
  summary: string;
};
type Props = {
  db: Workspace;
  edit: (i: Issue) => void;
  project: (name?: string) => void;
  create: (values?: Partial<Issue>) => void;
};
const colors = [
  "#e9b647",
  "#54bd98",
  "#8e96c6",
  "#8a90a2",
  "#8378ee",
  "#767985",
];
export function Timeline({ db, edit, project, create }: Props) {
  const { viewer } = useAccess();
  const [mode, setMode] = useState("Projects");
  const [filter, setFilter] = useState("");
  const [span, setSpan] = useState(28);
  const [date, setDate] = useState(today());
  const [hideDone, setHideDone] = useState(false);
  const now = today();
  const monday = shift(date, -((new Date(date).getUTCDay() + 6) % 7));
  const first = span === 7 ? monday : shift(monday, span === 28 ? -7 : -21);
  const last = shift(first, span - 1);
  const count = span === 7 ? 7 : span / 7;
  const all = db.issues.filter((i) => !i.archived && !i.triage);
  const issues = all.filter(
    (i) =>
      (!filter || i.project === filter) &&
      (!hideDone || !["Done", "Canceled"].includes(i.status)),
  );
  const rows: Entry[] =
    mode === "Projects"
      ? db.projects
          .filter((p) => !filter || p.name === filter)
          .map((p) => {
            const children = all.filter((i) => i.project === p.name);
            const stats = metrics(children, all, now);
            const dated = children.filter((i) => i.due || i.start);
            const starts = dated
              .map((i) => i.start || (i.created < i.due ? i.created : i.due))
              .sort();
            const ends = dated.map((i) => i.due || i.start!).sort();
            const planned = p.startDate || p.targetDate;
            return {
              key: p.name,
              name: p.name,
              color: p.color,
              start: planned ? p.startDate || p.targetDate! : starts[0] || "",
              end: planned ? p.targetDate || p.startDate! : ends.at(-1) || "",
              open: () => project(p.name),
              summary:
                (stats.percent === null
                  ? "No issues"
                  : stats.percent + "% done") +
                (!planned && dated.length ? " · From issues" : ""),
            };
          })
      : issues.map((i) => ({
          key: String(i.id),
          name: i.title,
          start: i.start || i.due,
          end: i.due || i.start || "",
          issue: i,
          color: colors[statuses.indexOf(i.status)],
          open: () => edit(i),
          summary: "NEA-" + i.id + " · " + stage(db, i.status),
        }));
  const shown = rows
    .filter((r) => r.start && r.end >= first && r.start <= last)
    .sort((a, b) => a.start.localeCompare(b.start));
  const outside = rows.filter(
    (r) => r.start && (r.end < first || r.start > last),
  );
  const unscheduled = rows.filter((r) => !r.start);
  function label(r: Entry) {
    return (
      <button
        className="timeline-label"
        key={r.key}
        onClick={r.open}
        title={r.name}
      >
        {r.issue ? (
          <Status value={r.issue.status} />
        ) : (
          <ProjectIcon db={db} name={r.name} />
        )}
        <span className="trim">
          {r.name}
          <small>{r.summary}</small>
        </span>
      </button>
    );
  }
  const createNew = () =>
    mode === "Projects"
      ? project()
      : create({
          project: filter,
          start: date >= first && date <= last ? date : first,
        });
  const todayPos = (100 * (distance(first, now) + 0.5)) / span;
  return (
    <div className="planning scroll">
      <div className="plan-tools">
        <div className="tabs">
          {["Projects", "Issues"].map((t) => (
            <button
              key={t}
              className={mode === t ? "active" : ""}
              onClick={() => setMode(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <ProjectSelect value={filter} change={setFilter} db={db} />
        {mode === "Issues" && (
          <label className="hide-done">
            <input
              checked={hideDone}
              type="checkbox"
              onChange={(e) => setHideDone(e.target.checked)}
            />
            Hide closed
          </label>
        )}
        <span className="grow" />
        {!viewer && (
          <button className="primary" onClick={createNew}>
            <Plus />
            New {mode === "Projects" ? "project" : "issue"}
          </button>
        )}
      </div>
      <div className="timeline-controls">
        <button
          aria-label="Previous period"
          onClick={() => setDate(shift(date, -span))}
        >
          <ChevronLeft />
        </button>
        <button className="display" onClick={() => setDate(now)}>
          Today
        </button>
        <button
          aria-label="Next period"
          onClick={() => setDate(shift(date, span))}
        >
          <ChevronRight />
        </button>
        <strong>
          {dateLabel(first)} – {dateLabel(last)}
        </strong>
        <span className="grow" />
        <select
          aria-label="Timeline zoom"
          value={span}
          onChange={(e) => setSpan(Number(e.target.value))}
        >
          <option value={7}>Week</option>
          <option value={28}>4 weeks</option>
          <option value={84}>12 weeks</option>
        </select>
      </div>
      <div className="timeline-scroll">
        <div
          className="timeline-table"
          style={{ minWidth: span === 84 ? 1060 : 730 }}
        >
          <div className="time-row time-head">
            <strong>
              {mode} · {shown.length}
            </strong>
            <div
              className="time-axis"
              style={{ gridTemplateColumns: "repeat(" + count + ",1fr)" }}
            >
              {Array.from({ length: count }, (_, n) => {
                const key = shift(first, (n * span) / count);
                return <span key={n}>{dateLabel(key)}</span>;
              })}
            </div>
          </div>
          {shown.map((r) => {
            const from = Math.max(0, distance(first, r.start)),
              to = Math.min(span - 1, distance(first, r.end));
            const caption =
              dateLabel(r.start) +
              (r.end !== r.start ? " – " + dateLabel(r.end) : "");
            return (
              <div key={r.key} className="time-row">
                {label(r)}
                <div
                  className="time-grid"
                  style={{ backgroundSize: 100 / count + "% 100%" }}
                >
                  {todayPos > 0 && todayPos < 100 && (
                    <i style={{ left: todayPos + "%" }} />
                  )}
                  <button
                    onClick={r.open}
                    className={
                      "time-bar " + (r.start === r.end ? "milestone" : "")
                    }
                    aria-label={r.name + " · " + caption}
                    title={r.name + " · " + caption}
                    style={{
                      left: (100 * from) / span + "%",
                      width: (100 * (to - from + 1)) / span + "%",
                      color: r.color,
                    }}
                  >
                    {r.start !== r.end && (
                      <span className="trim">{caption}</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {!shown.length && (
        <div className="plan-empty">
          <CalendarDays />
          Nothing scheduled in this period
        </div>
      )}
      <div className="plan-content time-bottom">
        <small>
          Open a row to edit dates. Projects without dates use the range of
          their scheduled issues. A single date appears as a diamond.
        </small>
        {[
          { title: "Unscheduled", items: unscheduled },
          { title: "Outside this period", items: outside },
        ].map(
          ({ title, items }) =>
            items.length > 0 && (
              <section key={title}>
                <h3>
                  {title} <span className="muted">{items.length}</span>
                </h3>
                {items.map((r) => (
                  <div key={r.key} className="plan-row">
                    {label(r)}
                    <span className="grow" />
                    {r.start ? (
                      <button
                        className="display"
                        onClick={() => setDate(r.start)}
                      >
                        Show {dateLabel(r.start)}
                      </button>
                    ) : (
                      !viewer && <button onClick={r.open}>Set dates</button>
                    )}
                  </div>
                ))}
              </section>
            ),
        )}
      </div>
    </div>
  );
}
