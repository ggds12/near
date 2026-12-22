import { useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, CalendarX2, Check, Search } from "lucide-react";
import { nothing, optionsFor, Value } from "./components";
import { stage } from "./operations";
import {
  closed,
  fieldTitle,
  today,
  type Field,
  type Workspace,
} from "./workspace";

const ask: Partial<Record<Field, string>> = {
  status: "Change status…",
  priority: "Set priority…",
  assignee: "Assign to…",
  label: "Add labels…",
  project: "Move to project…",
  cycle: "Add to cycle…",
};
function shortDay(date: string) {
  return new Date(date + "T12:00").toLocaleDateString("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
function DueMenu({
  value,
  pick,
}: {
  value: string;
  pick: (v: string) => void;
}) {
  const friday = (5 - new Date(today() + "T12:00").getDay() + 7) % 7;
  const presets: [string, string][] = [
    ["Today", today()],
    ["Tomorrow", today(1)],
    ...(friday > 1
      ? [["End of this week", today(friday)] as [string, string]]
      : []),
    ["In one week", today(7)],
    ["In two weeks", today(14)],
  ];
  return (
    <>
      <div className="menu-date">
        <input
          aria-label="Due date"
          type="date"
          defaultValue={value}
          onChange={(e) => {
            const next = e.target.value;
            if (e.target.validity.valid && next >= "1900") pick(next);
          }}
        />
      </div>
      {presets.map(([name, date]) => (
        <button key={name} onClick={() => pick(date)}>
          <CalendarDays />
          <span className="trim">{name}</span>
          <span className="hint">{shortDay(date)}</span>
          {value === date && <Check className="check" />}
        </button>
      ))}
      {value && (
        <button onClick={() => pick("")}>
          <CalendarX2 />
          <span className="trim">Remove due date</span>
        </button>
      )}
    </>
  );
}
/** Chooses the value of one property: type to narrow, arrows and Enter to pick. */
export function FieldMenu({
  db,
  field,
  me,
  chosen,
  pick,
  title,
  due = "",
}: {
  db: Workspace;
  field: Field;
  me: string;
  chosen: (v: string) => boolean;
  pick: (v: string) => void;
  title?: string;
  due?: string;
}) {
  const [query, setQuery] = useState("");
  const short = ["status", "priority"].includes(field);
  const all = [...(short ? [] : [""]), ...optionsFor(db, field)];
  if (field === "assignee")
    all
      .sort((a, b) => Number(b === me) - Number(a === me))
      .sort((a, b) => Number(!!a) - Number(!!b));
  const name = (v: string) =>
    field === "status" ? stage(db, v) : v || nothing[field] || "None";
  const q = query.trim().toLowerCase();
  const shown = all.filter((v) => name(v).toLowerCase().includes(q));
  const [at, setAt] = useState(() => Math.max(0, all.findIndex(chosen)));
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // On a touch screen the keyboard would cover the list.
  useLayoutEffect(() => {
    if (!matchMedia("(pointer: coarse)").matches)
      input.current?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    list.current
      ?.querySelector(".active")
      ?.scrollIntoView({ block: "nearest" });
  }, [at, q]);
  if (field === "due") return <DueMenu value={due} pick={pick} />;
  const load = (person: string) =>
    db.issues.filter(
      (i) => i.assignee === person && !i.archived && !i.triage && !closed(i),
    ).length;
  return (
    <>
      <div className="menu-search">
        <Search />
        <input
          ref={input}
          role="combobox"
          aria-expanded
          aria-controls="menu-options"
          aria-activedescendant={shown.length ? "menu-option-" + at : undefined}
          aria-label={title ?? ask[field] ?? fieldTitle[field]}
          placeholder={title ?? ask[field] ?? fieldTitle[field]}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (by && shown.length) {
              e.preventDefault();
              setAt((at + by + shown.length) % shown.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (shown[at] !== undefined) pick(shown[at]);
            } else if (short && !query && shown[Number(e.key) - 1]) {
              e.preventDefault();
              pick(shown[Number(e.key) - 1]);
            }
          }}
        />
      </div>
      <div
        className="menu-options"
        id="menu-options"
        role="listbox"
        aria-label={fieldTitle[field]}
        aria-multiselectable={field === "label" || undefined}
        ref={list}
      >
        {shown.map((v, n) => (
          <button
            key={v}
            id={"menu-option-" + n}
            role="option"
            tabIndex={-1}
            aria-selected={chosen(v)}
            className={n === at ? "active" : ""}
            onPointerMove={() => n !== at && setAt(n)}
            onClick={() => pick(v)}
          >
            <Value db={db} field={field} value={v} iconOnly />
            <span className="trim">{name(v)}</span>
            {field === "assignee" && v === me && (
              <span className="you">You</span>
            )}
            <span className="grow" />
            {field === "assignee" && !!v && !!load(v) && (
              <span className="hint">{load(v)} open</span>
            )}
            {chosen(v) ? (
              <Check className="check" />
            ) : (
              short && n < 9 && !q && <kbd>{n + 1}</kbd>
            )}
          </button>
        ))}
        {!shown.length && <p>Nothing matches “{query.trim()}”</p>}
      </div>
    </>
  );
}
