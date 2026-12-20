import { useEffect, useRef, useState } from "react";
import { lazy, Suspense } from "react";
const MarkdownPreview = lazy(() => import("./MarkdownPreview"));
const Blocks = lazy(() => import("./Blocks"));
import {
  Bold,
  Italic,
  ListChecks,
  Code,
  Paperclip,
  X,
  Download,
  AtSign,
  Heading2,
} from "lucide-react";
import { endpoint, type Workspace } from "./workspace";
import { useAccess } from "./Accounts";
import type { Attachment } from "./operations";

export function Writing({
  label,
  value,
  change,
}: {
  label: "Document" | "Description";
  value: string;
  change: (v: string) => void;
}) {
  const { viewer } = useAccess();
  const [mode, setMode] = useState<"Write" | "Blocks" | "Preview">(
    // Saved documents open ready to read.
    label === "Document" && value ? "Preview" : "Write",
  );
  const area = useRef<HTMLTextAreaElement>(null);
  function insert(prefix: string, suffix: string) {
    const el = area.current!;
    const { selectionStart: start, selectionEnd: end } = el;
    const selected = value.slice(start, end) || "Text";
    change(
      value.slice(0, start) + prefix + selected + suffix + value.slice(end),
    );
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        start + prefix.length,
        start + prefix.length + selected.length,
      );
    });
  }
  return (
    <div className="writing">
      {!viewer && (
        <div className="write-tools">
          {(["Write", "Blocks", "Preview"] as const).map((item) =>
            item === "Blocks" && label !== "Document" ? null : (
              <button
                key={item}
                type="button"
                aria-pressed={mode === item}
                onClick={() => setMode(item)}
              >
                {item}
              </button>
            ),
          )}
          <span className="grow" />
          {mode === "Write" &&
            (
              [
                ["Heading", Heading2, "## ", ""],
                ["Bold", Bold, "**", "**"],
                ["Italic", Italic, "_", "_"],
                ["Code", Code, "`", "`"],
                ["Checklist", ListChecks, "- [ ] ", ""],
              ] as const
            ).map(([name, Icon, a, b]) => (
              <button
                type="button"
                title={name}
                key={name}
                onClick={() => insert(a, b)}
              >
                <Icon />
              </button>
            ))}
        </div>
      )}
      {viewer || mode === "Preview" ? (
        <div className="markdown">
          <Suspense fallback="Loading preview…">
            <MarkdownPreview value={value} />
          </Suspense>
        </div>
      ) : mode === "Blocks" && label === "Document" ? (
        <Suspense fallback="Loading blocks…">
          <Blocks value={value} change={change} />
        </Suspense>
      ) : (
        <textarea
          ref={area}
          className={label === "Description" ? "description" : ""}
          aria-label={label}
          placeholder={
            label === "Description"
              ? "Add description…"
              : "Write with Markdown…"
          }
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </div>
  );
}
export function Description({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const { viewer } = useAccess();
  const [draft, setDraft] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  function finish() {
    if (draft !== null && draft !== value) change(draft);
    setDraft(null);
  }
  const pending = useRef(finish);
  pending.current = draft === null ? () => {} : finish;
  useEffect(() => () => pending.current(), []);
  useEffect(() => {
    if (draft === null) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [draft === null]);
  function start() {
    setDraft(value);
    requestAnimationFrame(() =>
      box.current?.querySelector("textarea")?.focus(),
    );
  }
  if (draft === null)
    return (
      <div
        className={"description-view" + (value ? "" : " unset")}
        onClick={(e) => {
          if (
            !viewer &&
            !(e.target as HTMLElement).closest("a") &&
            !getSelection()?.toString()
          )
            start();
        }}
      >
        {value ? (
          <div className="markdown">
            <Suspense fallback={value}>
              <MarkdownPreview value={value} />
            </Suspense>
          </div>
        ) : (
          !viewer && <span>Add description…</span>
        )}
        {!viewer && (
          <button className="edit-description" onClick={start}>
            Edit description
          </button>
        )}
      </div>
    );
  return (
    <div
      ref={box}
      data-editing
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget) && document.hasFocus())
          finish();
      }}
    >
      <Writing label="Description" value={draft} change={setDraft} />
    </div>
  );
}
const path = endpoint.replace("workspace", "files");
export function useFiles(
  initial?: Attachment[],
  change?: (files: Attachment[]) => void,
) {
  const { viewer, session } = useAccess();
  const [local, setLocal] = useState(initial);
  // With a change handler the caller owns the list and saves every update.
  const files = change ? initial : local;
  const latest = useRef({ files, change });
  latest.current = { files, change };
  function setFiles(
    update: (prev: Attachment[] | undefined) => Attachment[] | undefined,
  ) {
    const { files, change } = latest.current;
    if (change) change(update(files) ?? []);
    else setLocal(update);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  async function upload(items: File[]) {
    if (!items.length || busy || viewer) return;
    setBusy(true);
    setError("");
    try {
      const added: Attachment[] = [];
      for (const file of items) {
        if (!file.size || file.size > 10485760)
          throw new Error("Select a non-empty file up to 10 MB.");
        const r = await fetch(path + "&name=" + encodeURIComponent(file.name), {
          method: "POST",
          body: file,
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Near-User": String(session.user.id),
          },
        });
        const result = await r.json();
        if (!r.ok) throw new Error(result.error || "Upload failed.");
        if (change) added.push(result);
        else setFiles((prev) => [...(prev ?? []), result]);
      }
      if (added.length) setFiles((prev) => [...(prev ?? []), ...added]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }
  const controls = (
    <div
      className="attachments"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void upload([...e.dataTransfer.files]);
      }}
    >
      {files?.map((f) => {
        const url = path + "&id=" + encodeURIComponent(f.id);
        return (
          <div key={f.id} className="attached">
            {f.type.startsWith("image/") && (
              <a href={url + "&preview"} target="_blank" rel="noreferrer">
                <img alt={f.name} src={url + "&preview"} />
              </a>
            )}
            <a href={url} download={f.name} className="grow">
              <Download />
              <span className="trim">{f.name}</span>
              <small>{Math.ceil(f.size / 1024)} KB</small>
            </a>
            {!viewer && (
              <button
                type="button"
                aria-label={"Remove " + f.name}
                onClick={() =>
                  setFiles((prev) => prev?.filter((a) => a.id !== f.id))
                }
              >
                <X />
              </button>
            )}
          </div>
        );
      })}
      {!viewer && (
        <>
          <input
            ref={input}
            type="file"
            hidden
            multiple
            aria-label="Upload files"
            onChange={(e) => {
              void upload([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Paperclip />
            {busy ? "Uploading…" : "Attach files"}{" "}
            <small>Up to 10 MB each</small>
          </button>
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
  return { files, busy, controls };
}

// Files that belong to a saved comment cannot be removed.
export function Shown({ files }: { files: Attachment[] }) {
  return (
    <div className="attachments">
      {files.map((f) => {
        const url = path + "&id=" + encodeURIComponent(f.id);
        return (
          <div key={f.id} className="attached">
            {f.type.startsWith("image/") && (
              <a href={url + "&preview"} target="_blank" rel="noreferrer">
                <img alt={f.name} src={url + "&preview"} />
              </a>
            )}
            <a href={url} download={f.name} className="grow">
              <Download />
              <span className="trim">{f.name}</span>
              <small>{Math.ceil(f.size / 1024)} KB</small>
            </a>
          </div>
        );
      })}
    </div>
  );
}
export function CommentText({
  value,
  people,
}: {
  value: string;
  people: Workspace["people"];
}) {
  return (
    <div className="markdown">
      <Suspense fallback={value}>
        <MarkdownPreview value={value} people={people} />
      </Suspense>
    </div>
  );
}

export function Comment({
  people,
  value,
  change,
}: {
  people: Workspace["people"];
  value: string;
  change: (s: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(0);
  const match = value.slice(0, cursor).match(/(?:^|\s)@([^@\n]*)$/u);
  const options = match
    ? people.filter((p) =>
        p.name.toLowerCase().startsWith(match[1].toLowerCase()),
      )
    : [];
  function add(name: string) {
    const pos = cursor - (match ? match[1].length + 1 : 0);
    const before = value.slice(0, pos);
    const next =
      before +
      (before && !/\s$/.test(before) ? " " : "") +
      "@" +
      name +
      (name ? " " : "");
    change(next + value.slice(cursor));
    setCursor(next.length);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(next.length, next.length);
    });
  }
  return (
    <div className="comment-box">
      <textarea
        ref={ref}
        placeholder="Leave a comment… Type @ to mention"
        aria-label="Comment"
        value={value}
        onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
        onChange={(e) => {
          change(e.target.value);
          setCursor(e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (options.length && e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            add(options[0].name);
          }
        }}
      />
      <button type="button" title="Mention someone" onClick={() => add("")}>
        <AtSign />
      </button>
      {!!options.length && (
        <div className="mention-list">
          {options.map((p) => (
            <button key={p.name} type="button" onClick={() => add(p.name)}>
              @{p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
