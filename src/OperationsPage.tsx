import { ThemePicker } from "./ThemePicker";
import { accents, applyTheme, palettes, savedAccent } from "./themes";
import { useState, useEffect, type ReactNode } from "react";
import {
  Plus,
  Box,
  SquareStack,
  Pencil,
  Trash2,
  Building2,
  ArrowUp,
  ArrowDown,
  Check,
  Timer,
  ListFilter,
  Inbox,
  FileStack,
  CircleCheck,
} from "lucide-react";
import { Emoji, Modal, Heading, Status, Priority } from "./components";
import { useAccess } from "./Accounts";
import { useGlide } from "./motion";
import {
  newIssue,
  withBlockers,
  priorities,
  today,
  dateLabel,
  type Issue,
  type Workspace,
  nextId,
} from "./workspace";
import {
  defaults,
  stage,
  slaInfo,
  type Template,
  type Customer,
} from "./operations";
import { Gallery } from "./Gallery";
import { Writing } from "./Writing";
import { ask } from "./Ask";

type Props = {
  db: Workspace;
  update: (db: Workspace) => void;
  edit: (issue: Issue) => void;
  create: (values: Partial<Issue>) => void;
  openDocument: (name: string) => void;
};
function Sheet({
  title,
  close,
  save,
  children,
  action,
  disabled = false,
}: {
  title: string;
  close: () => void;
  save: () => void;
  children: ReactNode;
  action: string;
  disabled?: boolean;
}) {
  return (
    <Modal name={title} onClose={close}>
      <Heading name={title} close={close} />
      <form
        className="pad record-form op-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled) save();
        }}
      >
        {children}
        <button disabled={disabled} className="primary">
          {action}
        </button>
      </form>
    </Modal>
  );
}
function Page({
  title,
  description,
  tools,
  children,
}: {
  title: string;
  description: string;
  tools?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="scroll planning ops">
      <div className="plan-content">
        <div className="op-title">
          <h2>{title}</h2>
          <span className="grow" />
          {tools}
        </div>
        <p>{description}</p>
        {children}
      </div>
    </div>
  );
}
function Templates({ db, create, update, openDocument }: Props) {
  const { viewer } = useAccess();
  const [draft, set] = useState<Template>();
  const [project, setProject] = useState<Template>();
  const [name, setName] = useState("");
  const templates = db.templates ?? [];
  const duplicate = db.projects.some(
    (p) => p.name.toLowerCase() === name.trim().toLowerCase(),
  );
  function store() {
    if (!draft) return;
    const t = {
      ...draft,
      name: draft.name.trim(),
      tasks: draft.tasks.map((t) => t.trim()).filter(Boolean),
    };
    t.details = t.details?.filter((d) => t.tasks.includes(d.title));
    update({
      ...db,
      templates: templates.some((v) => v.id === t.id)
        ? templates.map((v) => (v.id === t.id ? t : v))
        : [...templates, t],
    });
    set(undefined);
  }
  function instantiate() {
    if (!project || duplicate || !name.trim()) return;
    const id = nextId(db);
    const number = (title: string) => {
      const n = project.tasks.indexOf(title);
      return n < 0 ? "" : String(id + n);
    };
    const fresh = project.tasks.map((title, n) => {
      const d = project.details?.find((d) => d.title === title);
      return withBlockers(
        {
          ...newIssue(id + n),
          title,
          description: d?.description ?? "",
          priority: d?.priority ?? project.priority,
          project: name.trim(),
          status: d?.status ?? db.policy?.initial ?? "Todo",
          milestone: d?.milestone,
        },
        (d?.after ?? []).map(number),
      );
    });
    update({
      ...db,
      projects: [
        ...db.projects,
        {
          name: name.trim(),
          icon: project.icon,
          color: "#9473ff",
          description: project.summary ?? project.description,
          content: project.summary ? project.description : undefined,
          milestones: project.milestones?.map((name) => ({ name, date: "" })),
          initiative: "",
        },
      ],
      issues: [...fresh, ...db.issues],
    });
    setProject(undefined);
  }
  function write(t: Template) {
    const base = t.title || t.name;
    let title = base;
    for (
      let n = 2;
      db.documents.some((d) => d.name.toLowerCase() === title.toLowerCase());
      n++
    )
      title = base + " " + n;
    update({
      ...db,
      documents: [
        ...db.documents,
        {
          name: title,
          body: t.description,
          project: t.project ?? "",
          icon: t.icon,
        },
      ],
    });
    openDocument(title);
  }
  function apply(t: Template, blank = false) {
    if (t.kind === "Document") write(t);
    else if (t.kind === "Issue")
      create({
        title: t.title || (blank ? "" : t.name),
        description: t.description,
        priority: t.priority,
        ...(t.status ? { status: t.status } : {}),
        ...(t.project ? { project: t.project } : {}),
        ...(t.labels?.length
          ? { label: t.labels[0], otherLabels: t.labels.slice(1) }
          : {}),
      });
    else {
      setName(t.title);
      setProject(t);
    }
  }
  return (
    <Page
      title="Template library"
      description="Reuse issue details or start a project with a list of issues."
      tools={
        !viewer && (
          <button
            className="primary"
            onClick={() =>
              set({
                id: crypto.randomUUID(),
                name: "",
                title: "",
                kind: "Issue",
                priority: "No priority",
                tasks: [],
                description: "",
              })
            }
          >
            <Plus />
            New template
          </button>
        )
      }
    >
      {templates.map((t) => (
        <div className="plan-row" key={t.id}>
          {t.icon ? (
            <Emoji value={t.icon} />
          ) : t.kind === "Project" ? (
            <Box />
          ) : (
            <SquareStack />
          )}
          <div className="grow">
            <strong>{t.name}</strong>
            <small>
              {t.kind} ·{" "}
              {t.kind === "Issue"
                ? t.title || t.name
                : t.kind === "Document"
                  ? t.title || t.name
                  : t.tasks.length + " issues"}
              {t.kind !== "Document" && " · " + t.priority}
              {t.summary && " · " + t.summary}
            </small>
          </div>
          {!viewer && (
            <>
              <button className="display" onClick={() => apply(t)}>
                Use template
              </button>
              <button aria-label={"Edit " + t.name} onClick={() => set(t)}>
                <Pencil />
              </button>
              <button
                aria-label={"Delete " + t.name}
                onClick={async () => {
                  if (
                    await ask({
                      title: "Delete “" + t.name + "”?",
                      text: "Issues and documents made from it will stay.",
                      action: "Delete template",
                      danger: true,
                    })
                  )
                    update({
                      ...db,
                      templates: templates.filter((v) => v.id !== t.id),
                    });
                }}
              >
                <Trash2 />
              </button>
            </>
          )}
        </div>
      ))}
      <Gallery
        viewer={viewer}
        use={(t) => apply(t, true)}
        save={(t) => update({ ...db, templates: [...templates, t] })}
      />
      {draft && (
        <Sheet
          title="Template"
          close={() => set(undefined)}
          save={store}
          action="Save template"
          disabled={!draft.name.trim()}
        >
          <input
            autoFocus
            required
            maxLength={120}
            aria-label="Template name"
            placeholder="Template name"
            value={draft.name}
            onChange={(e) => set({ ...draft, name: e.target.value })}
          />
          <label>
            Type
            <select
              aria-label="Template type"
              value={draft.kind}
              onChange={(e) =>
                set({ ...draft, kind: e.target.value as Template["kind"] })
              }
            >
              <option>Issue</option>
              <option>Project</option>
              <option>Document</option>
            </select>
          </label>
          <input
            aria-label="Default title"
            placeholder="Default title"
            value={draft.title}
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
          <Writing
            label="Description"
            value={draft.description}
            change={(description) => set({ ...draft, description })}
          />
          <label hidden={draft.kind === "Document"}>
            Issue priority
            <select
              aria-label="Issue priority"
              value={draft.priority}
              onChange={(e) => set({ ...draft, priority: e.target.value })}
            >
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {draft.kind === "Project" && (
            <textarea
              aria-label="Project issues"
              placeholder="Issue titles, one per line"
              value={draft.tasks.join("\n")}
              onChange={(e) =>
                set({ ...draft, tasks: e.target.value.split("\n") })
              }
            />
          )}
        </Sheet>
      )}
      {project && (
        <Sheet
          title={project.name}
          close={() => setProject(undefined)}
          save={instantiate}
          action="Create project"
          disabled={duplicate || !name.trim()}
        >
          <input
            autoFocus
            required
            aria-label="Project name"
            placeholder="Project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {duplicate && <small role="alert">Name already in use</small>}
          {project.tasks.map((t, i) => (
            <small key={i}>
              {i + 1}. {t}
            </small>
          ))}
        </Sheet>
      )}
    </Page>
  );
}
function Customers({ db, edit, update }: Props) {
  const { viewer } = useAccess();
  const [draft, set] = useState<Customer>();
  const [customer, choose] = useState<Customer>();
  const [text, describe] = useState("");
  const [issue, link] = useState("");
  const [priority, prioritize] = useState("No priority");
  const [query, search] = useState("");
  const list = db.customers ?? [],
    requests = db.requests ?? [];
  const shown = list.filter((c) =>
    [
      c.name,
      c.email,
      c.notes,
      ...requests.filter((r) => r.customer === c.id).map((r) => r.text),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  function save() {
    if (!draft) return;
    const c = { ...draft, name: draft.name.trim() };
    update({
      ...db,
      customers: list.some((v) => v.id === c.id)
        ? list.map((v) => (v.id === c.id ? c : v))
        : [...list, c],
    });
    set(undefined);
  }
  function submit() {
    if (!customer || !text.trim()) return;
    const id = issue ? Number(issue) : nextId(db);
    const request = {
      id: crypto.randomUUID(),
      customer: customer.id,
      text: text.trim(),
      created: today(),
      issue: id,
    };
    const fresh = {
      ...newIssue(id),
      title: text.trim().split("\n")[0].slice(0, 150),
      description: text.trim(),
      priority,
      triage: true,
      trackSla: true,
      status: "Backlog",
    };
    update({
      ...db,
      requests: [request, ...requests],
      issues: issue ? db.issues : [fresh, ...db.issues],
    });
    choose(undefined);
  }
  return (
    <Page
      title="Customer requests"
      description="Keep customer feedback connected to the issues that address it."
      tools={
        !viewer && (
          <button
            className="primary"
            onClick={() =>
              set({ id: crypto.randomUUID(), name: "", email: "", notes: "" })
            }
          >
            <Plus />
            New customer
          </button>
        )
      }
    >
      {!!list.length && (
        <input
          type="search"
          aria-label="Search customers"
          placeholder="Search customers and requests…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {!shown.length && (
        <div className="plan-empty">
          <Building2 />
          {query ? "No results" : "No customers yet"}
        </div>
      )}
      {shown.map((c) => {
        const related = requests.filter((r) => r.customer === c.id);
        return (
          <section className="client" key={c.id}>
            <div className="plan-row">
              <Building2 />
              <div className="grow">
                <strong>{c.name}</strong>
                <small>
                  {[c.email, related.length + " requests"]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              {!viewer && (
                <>
                  <button
                    className="display"
                    onClick={() => {
                      choose(c);
                      describe("");
                      link("");
                      prioritize("No priority");
                    }}
                  >
                    <Plus />
                    New request
                  </button>
                  <button aria-label={"Edit " + c.name} onClick={() => set(c)}>
                    <Pencil />
                  </button>
                  <button
                    aria-label={"Delete " + c.name}
                    onClick={async () => {
                      if (
                        await ask({
                          title: "Delete “" + c.name + "”?",
                          text: "Their requests will be deleted too. Linked issues will stay.",
                          action: "Delete customer",
                          danger: true,
                        })
                      )
                        update({
                          ...db,
                          customers: list.filter((v) => v.id !== c.id),
                          requests: requests.filter((r) => r.customer !== c.id),
                        });
                    }}
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </div>
            {c.notes && <p>{c.notes}</p>}
            {related.map((r) => {
              const i = db.issues.find((i) => i.id === r.issue)!;
              return (
                <div className="plan-row" key={r.id}>
                  <button className="grow op-link" onClick={() => edit(i)}>
                    <Status value={i.status} />
                    <span>
                      <strong>{r.text}</strong>
                      <small>
                        {dateLabel(r.created)} · NEA-{i.id} ·{" "}
                        {i.archived
                          ? "Archived"
                          : i.triage
                            ? "Triage"
                            : stage(db, i.status)}
                      </small>
                    </span>
                  </button>
                  {!viewer && (
                    <button
                      aria-label="Remove request"
                      onClick={async () => {
                        if (
                          await ask({
                            title: "Remove this request?",
                            text: "The issue will stay.",
                            action: "Remove request",
                            danger: true,
                          })
                        )
                          update({
                            ...db,
                            requests: requests.filter((v) => v.id !== r.id),
                          });
                      }}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
      {draft && (
        <Sheet
          title="Customer details"
          action="Save customer"
          close={() => set(undefined)}
          save={save}
          disabled={!draft.name.trim()}
        >
          <input
            autoFocus
            required
            maxLength={120}
            aria-label="Customer name"
            placeholder="Customer name"
            value={draft.name}
            onChange={(e) => set({ ...draft, name: e.target.value })}
          />
          <input
            type="email"
            aria-label="Contact email"
            placeholder="Contact email"
            value={draft.email}
            onChange={(e) => set({ ...draft, email: e.target.value })}
          />
          <textarea
            aria-label="Notes"
            placeholder="Notes"
            value={draft.notes}
            onChange={(e) => set({ ...draft, notes: e.target.value })}
          />
        </Sheet>
      )}
      {customer && (
        <Sheet
          title={"Request · " + customer.name}
          action={issue ? "Link request" : "Send to triage"}
          close={() => choose(undefined)}
          save={submit}
          disabled={!text.trim()}
        >
          <textarea
            autoFocus
            required
            aria-label="Request details"
            placeholder="What does the customer need?"
            value={text}
            onChange={(e) => describe(e.target.value)}
          />
          <select
            aria-label="Linked issue"
            value={issue}
            onChange={(e) => link(e.target.value)}
          >
            <option value="">Create a new issue in Triage</option>
            {db.issues
              .filter((i) => !i.archived)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  NEA-{i.id} · {i.title}
                </option>
              ))}
          </select>
          {!issue && (
            <label>
              Priority
              <select
                value={priority}
                onChange={(e) => prioritize(e.target.value)}
              >
                {priorities.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          )}
        </Sheet>
      )}
    </Page>
  );
}
function Triage({ db, update, edit, create }: Props) {
  const { viewer } = useAccess();
  const [tab, setTab] = useState("Pending");
  const tabsRef = useGlide<HTMLDivElement>("[aria-pressed=true]");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const all = db.issues.filter((i) => !i.archived);
  const rows = all
    .filter((i) =>
      tab === "Pending"
        ? i.triage
        : tab === "Resolved"
          ? i.sla?.end
          : i.sla && !i.sla.end,
    )
    .sort(
      (a, b) =>
        (slaInfo(a)?.deadline ?? Infinity) - (slaInfo(b)?.deadline ?? Infinity),
    );
  function decide(i: Issue, accept: boolean) {
    const status = accept ? "Todo" : "Canceled";
    const next = {
      ...i,
      triage: false,
      status,
      activity: [
        ...i.activity,
        {
          text: accept ? "Accepted in triage" : "Declined in triage",
          date: today(),
        },
      ],
    };
    update({ ...db, issues: db.issues.map((v) => (v.id === i.id ? next : v)) });
  }
  return (
    <Page
      title="Intake & SLA"
      description={
        "Accept issues into " +
        stage(db, "Todo") +
        " or decline them. SLA deadlines use elapsed hours from intake."
      }
      tools={
        !viewer && (
          <button
            className="primary"
            onClick={() =>
              create({ triage: true, trackSla: true, status: "Backlog" })
            }
          >
            <Plus />
            New intake
          </button>
        )
      }
    >
      <div className="op-tabs" ref={tabsRef}>
        {["Pending", "Open SLAs", "Resolved"].map((t, n) => {
          const Icon = [Inbox, Timer, CircleCheck][n];
          return (
            <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
              <Icon />
              <span>{t}</span>
            </button>
          );
        })}
      </div>
      {!rows.length && (
        <div className="plan-empty">
          <ListFilter />
          No issues in this queue
        </div>
      )}
      {rows.map((i) => {
        const sla = slaInfo(i, now);
        const names = db.requests
          ?.filter((r) => r.issue === i.id)
          .map((r) => db.customers?.find((c) => c.id === r.customer)?.name);
        return (
          <div className="plan-row" key={i.id}>
            <button className="grow op-link" onClick={() => edit(i)}>
              <Priority value={i.priority} />
              <span>
                <strong>{i.title}</strong>
                <small>
                  {[
                    "NEA-" + i.id,
                    ...new Set(names),
                    i.triage ? "Triage" : stage(db, i.status),
                    i.assignee,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
            </button>
            {sla && (
              <div className="sla" data-state={sla.state}>
                {sla.label}
                <small>{new Date(sla.deadline).toLocaleString()}</small>
              </div>
            )}
            {i.triage && !viewer && (
              <>
                <button className="display" onClick={() => decide(i, true)}>
                  <Check />
                  Accept
                </button>
                <button onClick={() => decide(i, false)}>Decline</button>
              </>
            )}
          </div>
        );
      })}
    </Page>
  );
}

type ThemeProps = {
  theme: string;
  chooseTheme: (id: string, from?: Element) => void;
};
function Appearance({ theme, chooseTheme }: ThemeProps) {
  const { session } = useAccess();
  const key = "appearance-" + session.user.id;
  const [accent, color] = useState(savedAccent(session.user.id));
  const [density, size] = useState(
    localStorage.getItem(key + "density") || "Comfortable",
  );
  useEffect(() => {
    localStorage.setItem(key + "accent", accent);
    localStorage.setItem(key + "density", density);
    applyTheme(session.user.id);
  }, [accent, density]);
  return (
    <div className="scroll settings-page">
      <div className="settings-column">
        <h2>Preferences</h2>
        <h3>Interface and theme</h3>
        <div className="card">
          <ThemePicker theme={theme} choose={chooseTheme} />

          {/* A palette brings its own accent. */}
          {!palettes.some((p) => p.id === theme) && (
            <div className="setting">
              <span>Accent color</span>
              {accents.map((c) => (
                <button
                  className="swatch"
                  key={c}
                  aria-label={"Accent " + c}
                  aria-pressed={accent === c}
                  style={{ background: c }}
                  onClick={() => color(c)}
                >
                  {accent === c && <Check />}
                </button>
              ))}
            </div>
          )}
          <label className="setting">
            <span>Issue list density</span>
            <select value={density} onChange={(e) => size(e.target.value)}>
              <option>Comfortable</option>
              <option>Compact</option>
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}
function Workflow({ db, update }: Props) {
  const { team } = useAccess();
  const locked = !!team && team.role !== "owner";
  const [policy, set] = useState(db.policy ?? defaults);
  const [saved, mark] = useState(false);
  function move(idx: number, step: number) {
    const order = policy.order.slice();
    order.splice(idx + step, 0, ...order.splice(idx, 1));
    set({ ...policy, order });
  }
  const conflict =
    new Set(
      policy.order.map((s) => (policy.names[s]?.trim() || s).toLowerCase()),
    ).size !== policy.order.length;
  return (
    <Page
      title="Statuses & SLAs"
      description="These settings apply to the entire workspace."
    >
      <form
        onChange={() => mark(false)}
        onSubmit={(e) => {
          e.preventDefault();
          if (!locked && !conflict) {
            update({ ...db, policy });
            mark(true);
          }
        }}
      >
        <fieldset disabled={locked}>
          <h3>Workflow</h3>
          <p>
            {locked ? "Only the team owner can edit these settings. " : ""}
            Rename and reorder the six stages. Integrations keep their original
            status mapping.
          </p>
          <label className="plan-row">
            <span className="grow">Default status for new issues</span>
            <select
              aria-label="Default status"
              value={policy.initial}
              onChange={(e) => set({ ...policy, initial: e.target.value })}
            >
              {policy.order
                .filter((s) => s !== "Done" && s !== "Canceled")
                .map((s) => (
                  <option key={s} value={s}>
                    {policy.names[s] || s}
                  </option>
                ))}
            </select>
          </label>
          {policy.order.map((s, n) => (
            <div className="plan-row stage" key={s}>
              <Status value={s} />
              <small>{s}</small>
              <input
                aria-label={"Name for " + s}
                maxLength={40}
                placeholder={s}
                value={policy.names[s] ?? ""}
                onChange={(e) =>
                  set({
                    ...policy,
                    names: { ...policy.names, [s]: e.target.value },
                  })
                }
              />
              <button
                type="button"
                disabled={!n}
                aria-label={"Move up " + s}
                onClick={() => {
                  mark(false);
                  move(n, -1);
                }}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                disabled={n === policy.order.length - 1}
                aria-label={"Move down " + s}
                onClick={() => {
                  mark(false);
                  move(n, 1);
                }}
              >
                <ArrowDown />
              </button>
            </div>
          ))}
          {conflict && (
            <small role="alert">Each stage needs a unique name.</small>
          )}
          <h3>Resolution SLA</h3>
          <p>
            Targets apply when tracking starts or priority changes. The last 20%
            of the window is marked at risk.
          </p>
          {priorities.map((p) => (
            <label className="plan-row" key={p}>
              <Priority value={p} />
              <span className="grow">{p}</span>
              <input
                type="number"
                aria-label={p + " SLA hours"}
                required
                min={1}
                max={8760}
                value={policy.hours[p] || ""}
                onChange={(e) =>
                  set({
                    ...policy,
                    hours: { ...policy.hours, [p]: Number(e.target.value) },
                  })
                }
              />
              hours
            </label>
          ))}
          {!locked && (
            <div className="op-title">
              <button
                type="button"
                onClick={() => {
                  mark(false);
                  set(defaults);
                }}
              >
                Reset defaults
              </button>
              <span className="grow" />
              {saved && <small role="status">Settings applied</small>}
              <button disabled={conflict} className="primary">
                Save settings
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </Page>
  );
}
export function Operations({
  page,
  ...props
}: Props & ThemeProps & { page: string }) {
  if (page === "Templates") return <Templates {...props} />;
  if (page === "Customers") return <Customers {...props} />;
  if (page === "Triage") return <Triage {...props} />;
  if (page === "Preferences") return <Appearance {...props} />;
  return <Workflow key={JSON.stringify(props.db.policy)} {...props} />;
}
