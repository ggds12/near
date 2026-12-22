import { stage } from "./operations";
import { ask } from "./Ask";
import { useState } from "react";
import { useGlide } from "./motion";
import {
  Pause,
  Play,
  Plus,
  Repeat2,
  Pencil,
  Trash2,
  Zap,
  History,
} from "lucide-react";
import { type Workspace, type Issue, dateLabel, fieldTitle } from "./workspace";
import { actions, events, choices, type Rule } from "./planning";
import { useAccess } from "./Accounts";
import { Modal, Heading } from "./components";

const triggerLabels = {
  created: "Issue created",
  unblocked: "Issue unblocked",
  status: "Status changes to",
  assignee: "Assigned to",
  priority: "Priority changes to",
  label: "Label changes to",
};
function explain(db: Workspace, r: Rule) {
  const target =
    r.action === "due"
      ? "Due in " + r.value + " days"
      : fieldTitle[r.action] +
        " → " +
        (r.action === "status" ? stage(db, r.value) : r.value || "None");
  return (
    [
      triggerLabels[r.event],
      r.event === "status" ? stage(db, r.match) : r.match,
      r.project ? "in " + r.project : "",
    ]
      .filter(Boolean)
      .join(" ") +
    " · " +
    target
  );
}
function RuleForm({
  db,
  rule,
  save,
  close,
}: {
  db: Workspace;
  rule: Rule;
  save: (r: Rule) => void;
  close: () => void;
}) {
  const [form, set] = useState(rule);
  const patch = (data: Partial<Rule>) => set({ ...form, ...data });
  const choicesForTrigger = choices(db, form.event);
  const title = db.rules?.some((r) => r.id === form.id)
    ? "Edit rule"
    : "New rule";
  return (
    <Modal name={title} onClose={close}>
      <Heading name={title} close={close} />
      <form
        className="rule-form pad"
        onSubmit={(e) => {
          e.preventDefault();
          save({ ...form, name: form.name.trim() });
        }}
      >
        <input
          autoFocus
          required
          placeholder="Rule name"
          aria-label="Rule name"
          maxLength={100}
          value={form.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
        <label>
          When
          <select
            value={form.event}
            aria-label="Trigger"
            onChange={(e) => {
              const event = e.target.value as Rule["event"];
              patch({ event, match: choices(db, event)[0] ?? "" });
            }}
          >
            {events.map((k) => (
              <option key={k} value={k}>
                {triggerLabels[k]}
              </option>
            ))}
          </select>
        </label>
        {form.event !== "created" && form.event !== "unblocked" && (
          <select
            aria-label="Trigger value"
            required
            value={form.match}
            onChange={(e) => patch({ match: e.target.value })}
          >
            {!choicesForTrigger.length && (
              <option value="">No matching options</option>
            )}
            {choicesForTrigger.map((o) => (
              <option key={o} value={o}>
                {form.event === "status" ? stage(db, o) : o}
              </option>
            ))}
          </select>
        )}
        <label>
          Project
          <select
            value={form.project}
            onChange={(e) => patch({ project: e.target.value })}
          >
            <option value="">All projects</option>
            {db.projects.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </select>
        </label>
        <label>
          Then
          <select
            aria-label="Action"
            value={form.action}
            onChange={(e) => {
              const action = e.target.value as Rule["action"];
              patch({
                action,
                value: action === "due" ? "3" : (choices(db, action)[0] ?? ""),
              });
            }}
          >
            {actions.map((k) => (
              <option value={k} key={k}>
                Set {fieldTitle[k].toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        {form.action === "due" ? (
          <label>
            Days from trigger
            <input
              type="number"
              required
              min="0"
              max="999"
              step="1"
              value={form.value}
              onChange={(e) => patch({ value: e.target.value })}
            />
          </label>
        ) : (
          <select
            aria-label="Action value"
            value={form.value}
            onChange={(e) => patch({ value: e.target.value })}
          >
            {["label", "assignee"].includes(form.action) && (
              <option value="">None</option>
            )}
            {choices(db, form.action).map((o) => (
              <option key={o} value={o}>
                {form.action === "status" ? stage(db, o) : o}
              </option>
            ))}
          </select>
        )}
        <small>{explain(db, form)}</small>
        <button
          className="primary"
          disabled={
            !form.name.trim() ||
            !!(form.match && !choicesForTrigger.includes(form.match))
          }
        >
          Save rule
        </button>
      </form>
    </Modal>
  );
}
type Props = {
  db: Workspace;
  update: (db: Workspace) => void;
  edit: (i: Issue) => void;
  create: () => void;
};
export function Automations({ db, update, edit, create }: Props) {
  const { viewer } = useAccess();
  const [tab, setTab] = useState("Rules");
  const tabsRef = useGlide<HTMLDivElement>(".active");
  const [draft, setDraft] = useState<Rule | null>(null);
  const rules = db.rules ?? [];
  const recurring = db.issues
    .filter((i) => i.repeat)
    .sort((a, b) => a.repeat!.next.localeCompare(b.repeat!.next));
  function save(r: Rule) {
    update({
      ...db,
      rules: rules.some((x) => x.id === r.id)
        ? rules.map((x) => (x.id === r.id ? r : x))
        : [...rules, r],
    });
    setDraft(null);
  }
  const history = db.issues
    .flatMap((i) =>
      i.activity
        .filter((a) => a.author === "Automation")
        .map((a) => ({ i, a })),
    )
    .sort((a, b) => b.a.date.localeCompare(a.a.date));
  return (
    <div className="scroll planning">
      <div className="plan-tools">
        <div className="tabs" ref={tabsRef}>
          {["Rules", "Recurring", "History"].map((t) => (
            <button
              className={t === tab ? "active" : ""}
              key={t}
              onClick={() => setTab(t)}
            >
              <span>{t}</span>
            </button>
          ))}
        </div>
        <span className="grow" />
        {!viewer && tab === "Rules" && (
          <button
            className="primary"
            disabled={rules.length >= 100}
            onClick={() =>
              setDraft({
                id: crypto.randomUUID(),
                name: "",
                enabled: true,
                event: "created",
                match: "",
                project: "",
                action: "priority",
                value: "High",
              })
            }
          >
            <Plus />
            New rule
          </button>
        )}
        {!viewer && tab === "Recurring" && (
          <button className="primary" onClick={() => create()}>
            <Plus />
            New issue
          </button>
        )}
      </div>
      <div className="plan-content">
        {tab === "Rules" ? (
          <>
            <h2>Workflow rules</h2>
            <p>
              Rules run on new events in this workspace. The first matching rule
              for each field wins. Automated changes do not trigger another
              rule.
            </p>
            {rules.map((r) => (
              <div key={r.id} className="plan-row">
                <Zap color={r.enabled ? "#a8a2ff" : "var(--muted)"} />
                <div className="grow">
                  <strong>{r.name}</strong>
                  <small>{explain(db, r)}</small>
                </div>
                <small>{r.enabled ? "Active" : "Paused"}</small>
                {!viewer && (
                  <>
                    <button
                      aria-label={(r.enabled ? "Pause " : "Enable ") + r.name}
                      title={r.enabled ? "Pause" : "Enable"}
                      onClick={() => save({ ...r, enabled: !r.enabled })}
                    >
                      {r.enabled ? <Pause /> : <Play />}
                    </button>
                    <button
                      aria-label={"Edit " + r.name}
                      onClick={() => setDraft(r)}
                    >
                      <Pencil />
                    </button>
                    <button
                      aria-label={"Delete " + r.name}
                      onClick={async () => {
                        if (
                          await ask({
                            title: "Delete “" + r.name + "”?",
                            text: "What the rule already changed will stay.",
                            action: "Delete rule",
                            danger: true,
                          })
                        )
                          update({
                            ...db,
                            rules: rules.filter((x) => x.id !== r.id),
                          });
                      }}
                    >
                      <Trash2 />
                    </button>
                  </>
                )}
              </div>
            ))}
            {!rules.length && (
              <div className="plan-empty">
                <Zap />
                <strong>No active rules</strong>
                <p>
                  Try assigning a reviewer when an issue moves to In Review.
                </p>
              </div>
            )}
          </>
        ) : tab === "Recurring" ? (
          <>
            <h2>Recurring issues</h2>
            <p>
              Set Repeat in an issue to schedule new copies. If the server was
              offline, only the latest missed occurrence is created.
            </p>
            {recurring.map((i) => (
              <button className="plan-row" key={i.id} onClick={() => edit(i)}>
                <Repeat2 />
                <span className="muted">NEA-{i.id}</span>
                <span className="grow trim">{i.title}</span>
                <small>{i.repeat!.frequency}</small>
                <span>
                  {i.archived || i.status === "Canceled"
                    ? "Paused"
                    : dateLabel(i.repeat!.next)}
                </span>
              </button>
            ))}
            {!recurring.length && (
              <div className="plan-empty">
                <Repeat2 />
                No recurring issues yet
              </div>
            )}
          </>
        ) : (
          <>
            <h2>Run history</h2>
            {history.map(({ i, a }, idx) => (
              <button className="plan-row" key={idx} onClick={() => edit(i)}>
                <History />
                <span className="grow">
                  <strong>
                    NEA-{i.id} · {i.title}
                  </strong>
                  <small>{a.text}</small>
                </span>
                <small>{dateLabel(a.date)}</small>
              </button>
            ))}
            {!history.length && (
              <div className="plan-empty">
                <History />
                No changes recorded yet
              </div>
            )}
          </>
        )}
      </div>
      {draft && (
        <RuleForm
          db={db}
          rule={draft}
          close={() => setDraft(null)}
          save={save}
        />
      )}
    </div>
  );
}
