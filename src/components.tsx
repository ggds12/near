import { stage } from "./operations";
import { Status } from "./StatusIcon";
export { Status };
import { CycleIcon } from "./Icons";
import { fadeCopy } from "./motion";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Box,
  Triangle,
  CircleUserRound,
  X,
  CalendarDays,
  Layers,
  PenTool,
  Network,
  PanelTop,
  Ellipsis,
  Link2,
  CornerDownRight,
} from "lucide-react";
import {
  blockersOf,
  labelsOf,
  withBlockers,
  withLabels,
  statuses,
  priorities,
  type Workspace,
  type Issue,
  type Field,
  dateLabel,
  fieldTitle,
} from "./workspace";

export function Priority({ value }: { value: string }) {
  const n = priorities.indexOf(value);
  if (n === 0) return <Ellipsis size={16} />;
  if (n === 1) return <b className="urgent">!</b>;
  return (
    <span className="bars">
      {[1, 2, 3].map((x) => (
        <i
          key={x}
          style={{ height: 3 + x * 3, opacity: x > 5 - n ? 0.23 : 1 }}
        />
      ))}
    </span>
  );
}
export function Avatar({ db, name }: { db: Workspace; name: string }) {
  const user = db.people.find((p) => p.name === name);
  return user?.photo ? (
    <img
      alt={name}
      src={
        user.photo.startsWith("/")
          ? user.photo
          : "/avatars/" + user.photo + ".jpg"
      }
      className="avatar"
    />
  ) : user ? (
    <span className="initials">{name.substring(0, 1)}</span>
  ) : (
    <CircleUserRound size={19} className="muted" />
  );
}
export function Emoji({ value }: { value: string }) {
  if (value.startsWith("data:image/"))
    return <img className="emoji picture" alt="" src={value} />;
  return (
    <span className="emoji" aria-hidden="true">
      {value}
    </span>
  );
}
export function TeamIcon({ icon }: { icon?: string | null }) {
  return (
    <span className={"team-icon" + (icon ? " custom" : "")}>
      {icon ? <Emoji value={icon} /> : <Triangle fill="currentColor" />}
    </span>
  );
}
export function ProjectIcon({ db, name }: { db: Workspace; name: string }) {
  const index = db.projects.findIndex((p) => p.name === name);
  const emoji = db.projects[index]?.icon;
  if (emoji) return <Emoji value={emoji} />;
  const Icon = [PanelTop, PenTool, Network, Box][index < 0 ? 3 : index % 4];
  return <Icon size={15} color={db.projects[index]?.color} />;
}
export function Value({
  db,
  field,
  value,
  iconOnly = false,
}: {
  db: Workspace;
  field: Field;
  value: string;
  iconOnly?: boolean;
}) {
  const icon = {
    status: <Status value={value} />,
    priority: <Priority value={value} />,
    assignee: <Avatar db={db} name={value} />,
    project: <ProjectIcon db={db} name={value} />,
    cycle: <CycleIcon />,
    due: <CalendarDays size={14} />,
    label: value ? (
      <span
        className="dot"
        style={{ background: db.labels.find((l) => l.name === value)?.color }}
      />
    ) : (
      <Layers size={14} />
    ),
    parent: <CornerDownRight size={15} />,
    blockedBy: <Link2 size={15} />,
  }[field];
  return (
    <>
      {icon}
      {!iconOnly && (
        <span className="trim">
          {!value
            ? fieldTitle[field]
            : field === "due"
              ? dateLabel(value)
              : ["parent", "blockedBy"].includes(field)
                ? "NEA-" + value
                : field === "status"
                  ? stage(db, value)
                  : value}
        </span>
      )}
    </>
  );
}
export function Modal({
  children,
  onClose,
  style = "",
  name,
}: {
  children: ReactNode;
  onClose: () => void;
  style?: string;
  name: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    // The browser picks the first control, which is often the close button.
    if (document.activeElement?.ariaLabel === "Close")
      el.querySelector<HTMLElement>(
        "input:not([type=file], [type=checkbox], :disabled), textarea:not(:disabled)",
      )?.focus();
    return () => {
      fadeCopy(el);
      el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={style}
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
export function Heading({
  name,
  close,
  children,
}: {
  name: ReactNode;
  close: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="modal-header">
      {name}
      <span className="grow" />
      {children}
      <button aria-label="Close" onClick={close}>
        <X />
      </button>
    </div>
  );
}
export function optionsFor(db: Workspace, f: Field, issue?: Issue) {
  switch (f) {
    case "status":
      return db.policy?.order ?? statuses;
    case "priority":
      return priorities;
    case "assignee":
      return db.people.map((p) => p.name);
    case "label":
      return db.labels.map((p) => p.name);
    case "project":
      return db.projects.map((p) => p.name);
    case "cycle":
      return db.cycles.map((p) => p.name);
    case "blockedBy":
    case "parent":
      return db.issues
        .filter((i) => !i.archived && i.id !== issue?.id)
        .map((p) => String(p.id));
    default:
      return [];
  }
}
// Browsers report partial dates while someone types the year.
export function DateField({
  label,
  value,
  change,
  ...rest
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  required?: boolean;
  min?: string;
  max?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="property">
      <span>{label}</span>
      <span className="property-value">
        <input
          {...rest}
          aria-label={label}
          type="date"
          value={draft}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            if (e.target.validity.valid && (!next || next >= "1900"))
              change(next);
          }}
          onBlur={() => setDraft(value)}
        />
      </span>
    </label>
  );
}
const placeholder: Partial<Record<Field, string>> = {
  priority: "Set priority",
  assignee: "Assign",
  label: "Add label",
  project: "Add to project",
  cycle: "Add to cycle",
};
// An issue can hold several labels and blockers. The main select edits the first.
export function Extras({
  db,
  issue,
  f,
  change,
}: {
  db: Workspace;
  issue: Issue;
  f: "label" | "blockedBy";
  change: (next: Issue) => void;
}) {
  const label = f === "label";
  const now = label ? labelsOf(issue) : blockersOf(issue);
  const set = (next: string[]) =>
    change(label ? withLabels(issue, next) : withBlockers(issue, next));
  const title = (v: string) =>
    label
      ? v
      : "NEA-" +
        v +
        " " +
        (db.issues.find((i) => String(i.id) === v)?.title ?? "");
  if (!now.length) return null;
  return (
    <div className="extra-values">
      {now.slice(1).map((v) => (
        <span className="extra-value" key={v} title={title(v)}>
          <Value db={db} field={f} value={v} iconOnly />
          <span className="trim">{title(v)}</span>
          <button
            type="button"
            aria-label={"Remove " + title(v)}
            onClick={() => set(now.filter((x) => x !== v))}
          >
            <X size={12} />
          </button>
        </span>
      ))}
      <select
        aria-label={label ? "Add another label" : "Add another blocker"}
        value=""
        onChange={(e) => set([...now, e.target.value])}
      >
        <option value="">{label ? "+ Add label" : "+ Add blocker"}</option>
        {optionsFor(db, f, issue)
          .filter((v) => !now.includes(v))
          .map((v) => (
            <option key={v} value={v}>
              {title(v)}
            </option>
          ))}
      </select>
    </div>
  );
}
export function Property({
  db,
  issue,
  f,
  change,
}: {
  db: Workspace;
  issue: Issue;
  f: Field;
  change: (v: string) => void;
}) {
  return (
    <label className={"property p-" + f + (issue[f] ? "" : " unset")}>
      <span>{fieldTitle[f]}</span>
      <span className="property-value">
        {f === "due" ? (
          <input
            aria-label="Due date"
            type="date"
            value={issue.due}
            onChange={(e) => change(e.target.value)}
          />
        ) : (
          <>
            <Value db={db} field={f} value={issue[f]} iconOnly />
            <span className="trim">
              {["parent", "blockedBy"].includes(f) && issue[f]
                ? "NEA-" + issue[f]
                : f === "status"
                  ? stage(db, issue[f])
                  : f === "priority" && issue[f] === "No priority"
                    ? "Set priority"
                    : issue[f] || (placeholder[f] ?? "None")}
            </span>
            <select
              aria-label={fieldTitle[f]}
              value={issue[f]}
              onChange={(e) => change(e.target.value)}
            >
              {!["status", "priority"].includes(f) && (
                <option value="">None</option>
              )}
              {optionsFor(db, f, issue).map((v) => (
                <option key={v} value={v}>
                  {["parent", "blockedBy"].includes(f)
                    ? "NEA-" +
                      v +
                      " " +
                      db.issues.find((i) => String(i.id) === v)?.title
                    : f === "status"
                      ? stage(db, v)
                      : v}
                </option>
              ))}
            </select>
          </>
        )}
      </span>
    </label>
  );
}
