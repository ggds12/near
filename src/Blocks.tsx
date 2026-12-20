import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Undo2 } from "lucide-react";
import {
  convert,
  edit,
  insert,
  kindNames,
  list,
  move,
  readBlocks,
  remove,
  singleLine,
  writeBlocks,
  type Block,
  type Blocks as Doc,
  type Kind,
} from "./markdownBlocks";
import "./blocks.css";

function Text({
  block,
  index,
  change,
  onKeyDown,
}: {
  block: Block;
  index: number;
  change: (text: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    function fit() {
      el.style.height = "0";
      el.style.height = el.scrollHeight + "px";
    }
    fit();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [block.text, block.kind]);
  return (
    <textarea
      ref={ref}
      rows={1}
      data-block={block.id}
      aria-label={"Block " + (index + 1) + " · " + kindNames[block.kind]}
      placeholder={
        block.kind === "paragraph" ? "Write something…" : kindNames[block.kind]
      }
      spellCheck={!["code", "raw"].includes(block.kind)}
      value={block.text}
      onChange={(e) => change(e.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}

export default function Blocks({
  value,
  change,
}: {
  value: string;
  change: (value: string) => void;
}) {
  const [doc, setDoc] = useState(() => readBlocks(value));
  const [past, setPast] = useState<Doc[]>([]);
  const typing = useRef(-1);
  const focus = useRef<[number, number] | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const { items, eol } = doc;
  useLayoutEffect(() => {
    if (!focus.current) return;
    const [id, position] = focus.current;
    focus.current = null;
    const el = root.current?.querySelector<HTMLTextAreaElement>(
      '[data-block="' + id + '"]',
    );
    el?.focus();
    el?.setSelectionRange(position, position);
  });
  // Typing in one block is a single undo step.
  function commit(next: Doc, typed = -1) {
    if (typed < 0 || typed !== typing.current)
      setPast([...past.slice(-99), doc]);
    typing.current = typed;
    setDoc(next);
    change(writeBlocks(next.items, next.tail));
  }
  function set(n: number, block: Block, typed = -1) {
    commit(
      { ...doc, items: items.map((b, j) => (j === n ? block : b)) },
      typed,
    );
  }
  function add(after: number, kind: Kind, text = "", base = doc) {
    const next = insert(base, after, kind, text);
    focus.current = [next.items[after + 1].id, 0];
    commit(next);
  }
  function undo() {
    const previous = past.at(-1);
    if (!previous) return;
    setPast(past.slice(0, -1));
    typing.current = -1;
    setDoc(previous);
    change(writeBlocks(previous.items, previous.tail));
  }
  function key(e: KeyboardEvent<HTMLTextAreaElement>, b: Block, n: number) {
    if (e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const { selectionStart: start, selectionEnd: end } = e.currentTarget;
    const splits = singleLine(b.kind) || b.kind === "paragraph";
    if (e.key === "Enter" && splits && (!e.shiftKey || singleLine(b.kind))) {
      e.preventDefault();
      if (list(b.kind) && !b.text) {
        focus.current = [b.id, 0];
        set(n, convert(b, "paragraph", eol));
        return;
      }
      const head = edit(b, b.text.slice(0, start), eol);
      const base = { ...doc, items: items.map((x, j) => (j === n ? head : x)) };
      add(n, list(b.kind) ? b.kind : "paragraph", b.text.slice(end), base);
    } else if (e.key === "Backspace" && !b.text && items.length > 1) {
      e.preventDefault();
      const target = items[n - 1] ?? items[1];
      focus.current = [target.id, n ? target.text.length : 0];
      commit(remove(doc, n));
    }
  }
  return (
    <div className="blocks" ref={root}>
      {items.map((b, n) => (
        <div className="block" data-kind={b.kind} key={b.id}>
          <div className="block-lead">
            {b.kind === "task" ? (
              <input
                type="checkbox"
                aria-label={"Complete " + (b.text || "item")}
                checked={/\[[xX]\]/.test(b.prefix)}
                onChange={(e) =>
                  set(n, {
                    ...b,
                    prefix: b.prefix.replace(
                      /\[[ xX]\]/,
                      e.target.checked ? "[x]" : "[ ]",
                    ),
                  })
                }
              />
            ) : b.kind === "bullet" ? (
              "•"
            ) : b.kind === "number" ? (
              b.prefix.trim()
            ) : null}
          </div>
          <Text
            block={b}
            index={n}
            change={(text) =>
              set(
                n,
                edit(
                  b,
                  singleLine(b.kind) ? text.replace(/\r\n?|\n/g, " ") : text,
                  eol,
                ),
                b.id,
              )
            }
            onKeyDown={(e) => key(e, b, n)}
          />
          <div className="block-tools">
            <select
              aria-label={"Type of block " + (n + 1)}
              value={b.kind}
              onChange={(e) => {
                focus.current = [b.id, 0];
                const items = doc.items.slice();
                items[n] = convert(b, e.target.value as Kind, eol);
                // Spacing depends on the type, so recompute it in place.
                commit(move({ ...doc, items }, n, n));
              }}
            >
              {Object.entries(kindNames).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!n}
              aria-label={"Move block " + (n + 1) + " up"}
              onClick={() => commit(move(doc, n, n - 1))}
            >
              <ArrowUp />
            </button>
            <button
              type="button"
              disabled={n === items.length - 1}
              aria-label={"Move block " + (n + 1) + " down"}
              onClick={() => commit(move(doc, n, n + 1))}
            >
              <ArrowDown />
            </button>
            <button
              type="button"
              aria-label={"Add block after " + (n + 1)}
              onClick={() => add(n, list(b.kind) ? b.kind : "paragraph")}
            >
              <Plus />
            </button>
            <button
              type="button"
              aria-label={"Delete block " + (n + 1)}
              onClick={() => commit(remove(doc, n))}
            >
              <Trash2 />
            </button>
          </div>
        </div>
      ))}
      <div className="blocks-foot">
        <button
          type="button"
          onClick={() => add(items.length - 1, "paragraph")}
        >
          <Plus />
          Add block
        </button>
        <button type="button" disabled={!past.length} onClick={undo}>
          <Undo2 />
          Undo
        </button>
      </div>
    </div>
  );
}
