import { useMemo, useState } from "react";
import { FileUp } from "lucide-react";
import { Heading, Modal, Status } from "./components";
import { useAccess } from "./Accounts";
import { statuses, type Workspace } from "./workspace";
import { stage } from "./operations";
import {
  parseLinear,
  planImport,
  sizeLimit,
  type Choices,
  type Source,
} from "./importLinear";

export function ImportDialog({
  db,
  close,
  update,
  done,
}: {
  db: Workspace;
  close: () => void;
  update: (db: Workspace) => void;
  done: (count: number) => void;
}) {
  const { team } = useAccess();
  const [source, setSource] = useState<Source>();
  const [choices, setChoices] = useState<Choices>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const plan = useMemo(
    () => source && choices && planImport(db, source, choices),
    [db, source, choices],
  );
  async function open(file?: File) {
    if (!file) return;
    setError("");
    setSource(undefined);
    setName(file.name);
    try {
      if (file.size > 20000000) throw new Error("Choose a file up to 20 MB.");
      const next = parseLinear(await file.text());
      setChoices({
        team: "",
        archived: true,
        statuses: Object.fromEntries(
          next.statuses.map((s) => [s.name, s.guess]),
        ),
        people: Object.fromEntries(
          next.people.map(({ name }) => [
            name,
            db.people.find((p) => p.name.toLowerCase() === name.toLowerCase())
              ?.name ?? (team ? "" : name),
          ]),
        ),
      });
      setSource(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file.");
    }
  }
  const large = !!plan && plan.size > sizeLimit;
  const rules = db.rules?.some((r) => r.enabled && r.event === "created");
  const people = db.people.map((p) => p.name);
  return (
    <Modal name="Import from Linear" style="importer" onClose={close}>
      <Heading name="Import from Linear" close={close} />
      <div className="pad">
        <p>
          In Linear, export your issues as CSV and select the file here. It is
          read in this browser. Nothing is sent to Linear or changed there.
        </p>
        <label className="import-file">
          <FileUp />
          <span className="trim">{name || "Choose a CSV file"}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="Linear CSV file"
            onChange={(e) => {
              void open(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {source && choices && plan && (
          <>
            <div className="import-counts">
              <span>
                <b>{plan.added.length}</b> new issues
              </span>
              <span>
                <b>{plan.skipped + source.repeated}</b> duplicates skipped
              </span>
              <span>
                <b>{plan.created.projects}</b> new projects
              </span>
              <span>
                <b>{plan.created.labels}</b> new labels
              </span>
              <span>
                <b>{plan.created.cycles}</b> new cycles
              </span>
            </div>
            {source.teams.length > 1 && (
              <label className="plan-row">
                <span className="grow">Team</span>
                <select
                  value={choices.team}
                  onChange={(e) =>
                    setChoices({ ...choices, team: e.target.value })
                  }
                >
                  <option value="">All teams</option>
                  {source.teams.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            )}
            {source.archived > 0 && (
              <label className="plan-row">
                <span className="grow">
                  Include {source.archived} archived issues
                </span>
                <input
                  type="checkbox"
                  checked={choices.archived}
                  onChange={(e) =>
                    setChoices({ ...choices, archived: e.target.checked })
                  }
                />
              </label>
            )}
            <h3>Statuses</h3>
            {source.statuses.map((s) => (
              <label className="plan-row" key={s.name}>
                <Status value={choices.statuses[s.name]} />
                <span className="grow">
                  {s.name} <small>{s.count}</small>
                </span>
                <select
                  aria-label={"Status for " + s.name}
                  value={choices.statuses[s.name]}
                  onChange={(e) =>
                    setChoices({
                      ...choices,
                      statuses: {
                        ...choices.statuses,
                        [s.name]: e.target.value,
                      },
                    })
                  }
                >
                  {(db.policy?.order ?? statuses).map((v) => (
                    <option key={v} value={v}>
                      {stage(db, v)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {!!source.people.length && <h3>Assignees</h3>}
            {source.people.map((p) => (
              <label className="plan-row" key={p.name}>
                <span className="grow">
                  {p.name} <small>{p.count}</small>
                </span>
                <select
                  aria-label={"Assignee for " + p.name}
                  value={choices.people[p.name]}
                  onChange={(e) =>
                    setChoices({
                      ...choices,
                      people: { ...choices.people, [p.name]: e.target.value },
                    })
                  }
                >
                  <option value="">Unassigned</option>
                  {people.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                  {!team && !people.includes(p.name) && (
                    <option value={p.name}>Add {p.name}</option>
                  )}
                </select>
              </label>
            ))}
            {!!plan.added.length && <h3>Preview</h3>}
            {plan.added
              .slice(-8)
              .reverse()
              .map((i) => (
                <div className="plan-row" key={i.id}>
                  <Status value={i.status} />
                  <span className="grow">{i.title}</span>
                  <small>{i.external}</small>
                </div>
              ))}
            {plan.added.length > 8 && (
              <small>+ {plan.added.length - 8} more</small>
            )}
            <p>
              NEAR keeps one label per issue. Extra labels, estimates and
              milestones go to the issue activity. Comments and attachment files
              are not part of the CSV.
              {plan.unlinked > 0 &&
                " " +
                  plan.unlinked +
                  " links could not be kept because the related issue is missing or would create a loop."}
              {rules && " Your automation rules for new issues will apply."}
            </p>
            {large && (
              <p role="alert">
                This import exceeds the workspace size limit. Import one team at
                a time or leave archived issues out.
              </p>
            )}
            <div className="import-actions">
              <button onClick={close}>Cancel</button>
              <button
                className="primary"
                disabled={large || !plan.added.length}
                onClick={() => {
                  update(plan.next);
                  done(plan.added.length);
                }}
              >
                {plan.added.length
                  ? "Import " + plan.added.length + " issues"
                  : "Nothing new to import"}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
