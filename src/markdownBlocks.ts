import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import type { ListItem, RootContent } from "mdast";

export const kindNames = {
  paragraph: "Paragraph",
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  h4: "Heading 4",
  h5: "Heading 5",
  h6: "Heading 6",
  bullet: "Bulleted list",
  number: "Numbered list",
  task: "Checklist",
  quote: "Quote",
  code: "Code",
  raw: "Raw Markdown",
} as const;
export type Kind = keyof typeof kindNames;
export type Block = {
  id: number;
  kind: Kind;
  before: string;
  prefix: string;
  text: string;
  suffix: string;
};
export type Blocks = { items: Block[]; tail: string; eol: string };
const parser = unified().use(parse).use(gfm);
const newline = /\r\n?|\n/g;
export const list = (kind: Kind) => ["bullet", "number", "task"].includes(kind);

function readBlock(
  node: RootContent | ListItem,
  source: string,
  before: string,
  id: number,
): Block {
  const block: Block = {
    id,
    before,
    kind: "raw",
    prefix: "",
    text: source,
    suffix: "",
  };
  switch (node.type) {
    case "paragraph":
      return { ...block, kind: "paragraph" };
    case "heading": {
      const heading = /^( {0,3}#{1,6}[ \t]*)(.*?)([ \t]+#+[ \t]*)?$/.exec(
        source,
      );
      if (heading)
        return {
          ...block,
          kind: ("h" + node.depth) as Kind,
          prefix: heading[1],
          text: heading[2],
          suffix: heading[3] ?? "",
        };
      break;
    }
    case "listItem": {
      const item =
        /^( {0,3}([-*+]|\d{1,9}[.)])[ \t]*(?:\[([ xX])\](?:[ \t]+|$))?)(.*)$/.exec(
          source,
        );
      if (item)
        return {
          ...block,
          kind: item[3] ? "task" : /^\d/.test(item[2]) ? "number" : "bullet",
          prefix: item[1],
          text: item[4],
        };
      break;
    }
    case "blockquote": {
      const prefix = /^ {0,3}> ?/.exec(source)?.[0];
      if (
        prefix &&
        node.children.every((n) => n.type === "paragraph") &&
        source.split(newline).every((line) => line.startsWith(prefix))
      ) {
        return {
          ...block,
          kind: "quote",
          prefix,
          text: source
            .slice(prefix.length)
            .replace(/(\r\n?|\n) {0,3}> ?/g, (match) =>
              match.slice(0, -prefix.length),
            ),
        };
      }
      break;
    }
    case "code": {
      const open = /^(~{3,}|`{3,})[^\r\n]*(?:\r\n?|\n)/.exec(source);
      if (!open) break;
      const close = /(?:\r\n?|\n)( {0,3}(~{3,}|`{3,})[ \t]*)$/.exec(source);
      if (close && close[2].startsWith(open[1])) {
        const suffix = close.index < open[0].length ? close[1] : close[0];
        return {
          ...block,
          kind: "code",
          prefix: open[0],
          text: source.slice(open[0].length, -suffix.length),
          suffix,
        };
      }
      break;
    }
  }
  return block;
}

// Headings and list items hold one line. A line break would end the block.
export const singleLine = (kind: Kind) => /^h\d$/.test(kind) || list(kind);

// Use the preview parser for boundaries only. Keep exact source slices, even
// for syntax we don't edit visually, and never stringify the Markdown tree.
export function readBlocks(value: string): Blocks {
  const items: Block[] = [];
  let cursor = 0;
  function append(node: RootContent | ListItem) {
    const { start, end } = node.position!;
    const offset = start.offset! - (start.column - 1);
    items.push(
      readBlock(
        node,
        value.slice(offset, end.offset),
        value.slice(cursor, offset),
        items.length,
      ),
    );
    cursor = end.offset!;
  }
  for (const node of parser.parse(value).children) {
    if (
      node.type === "list" &&
      node.children.every(
        (item) =>
          item.position!.start.line === item.position!.end.line &&
          item.children.every((child) => child.type === "paragraph"),
      )
    )
      node.children.forEach(append);
    else append(node);
  }
  if (!items.length)
    items.push({
      id: 0,
      before: "",
      kind: "paragraph",
      prefix: "",
      text: value,
      suffix: "",
    });
  return {
    items,
    tail: value.slice(items.length === 1 && !cursor ? value.length : cursor),
    eol: value.match(newline)?.[0] ?? "\n",
  };
}

function renderBlock({ kind, prefix, text, suffix }: Block): string {
  if (kind === "quote") text = text.replace(newline, (end) => end + prefix);
  return prefix + text + suffix;
}

export function writeBlocks(items: Block[], tail: string) {
  return (
    items.map((block) => block.before + renderBlock(block)).join("") + tail
  );
}

export function edit(block: Block, text: string, eol: string): Block {
  let { prefix, suffix, kind } = block;
  if (text && (kind.startsWith("h") || list(kind)) && !/\s$/.test(prefix))
    prefix += " ";
  if (kind === "code") {
    // A pasted closing fence inside a code sample must remain literal code.
    const fence = prefix.match(/^~+|^`+/)![0];
    for (const line of text.split(newline)) {
      const run = /^ {0,3}(~+|`+)[ \t]*$/.exec(line)?.[1];
      if (
        run?.startsWith(fence) &&
        run.length >= prefix.match(/^~+|^`+/)![0].length
      ) {
        prefix = prefix.replace(/^~+|^`+/, run + run[0]);
        suffix = suffix.replace(/~+|`+/, run + run[0]);
      }
    }
    if (text && !/^[\r\n]/.test(suffix)) suffix = eol + suffix;
  }
  return { ...block, prefix, text, suffix };
}

export function convert(block: Block, kind: Kind, eol: string): Block {
  const prefix =
    {
      paragraph: "",
      bullet: "- ",
      number: "1. ",
      task: "- [ ] ",
      quote: "> ",
      code: "```" + eol,
      raw: "",
    }[kind as Exclude<Kind, "h1" | "h2" | "h3" | "h4" | "h5" | "h6">] ??
    "#".repeat(Number(kind[1])) + " ";
  let text = kind === "raw" ? renderBlock(block) : block.text;
  if (singleLine(kind)) text = text.replace(newline, " ");
  return edit(
    { ...block, kind, prefix, suffix: kind === "code" ? eol + "```" : "" },
    text,
    eol,
  );
}

const continues = (a: Block, b: Block) =>
  list(a.kind) &&
  list(b.kind) &&
  (a.kind === "number") === (b.kind === "number");
// Adjacent blocks need a blank line unless they continue the same list.
export function separate(items: Block[], eol: string): Block[] {
  return items.map((block, n) => {
    const prior = items[n - 1];
    if (!prior) return block;
    const missing =
      (continues(prior, block) ? 1 : 2) -
      (block.before.match(newline)?.length ?? 0);
    return missing > 0
      ? { ...block, before: eol.repeat(missing) + block.before }
      : block;
  });
}
export function insert(
  { items, tail, eol }: Blocks,
  after: number,
  kind: Kind,
  text = "",
): Blocks {
  const prior = items[after];
  const id = Math.max(...items.map((b) => b.id)) + 1;
  const empty: Block = {
    id,
    kind: "paragraph",
    before: "",
    prefix: "",
    text: text,
    suffix: "",
  };
  let next = convert(empty, kind, eol);
  // Keep the author's list marker and continue the numbering.
  if (prior?.kind === kind && list(kind)) {
    const prefix = prior.prefix
      .replace(/\d+/, (n) => String(Number(n) + 1))
      .replace(/\[[xX]\]/, "[ ]");
    next = edit({ ...next, prefix }, text, eol);
  }
  return {
    items: separate(
      [...items.slice(0, after + 1), next, ...items.slice(after + 1)],
      eol,
    ),
    tail,
    eol,
  };
}
export function move(
  { items, tail, eol }: Blocks,
  from: number,
  to: number,
): Blocks {
  if (!items[to]) return { items, tail, eol };
  const next = items.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  if (from === to) return { items: separate(next, eol), tail, eol };
  const spaced = next.map((b, n) => {
    if (!n) return { ...b, before: items[0].before };
    const prior = next[n - 1];
    // New neighbors get standard spacing. Other gaps keep the author's.
    return items[items.indexOf(b) - 1] === prior
      ? b
      : { ...b, before: continues(prior, b) ? eol : eol + eol };
  });
  return { items: separate(spaced, eol), tail, eol };
}
export function remove({ items, tail, eol }: Blocks, at: number): Blocks {
  if (items.length === 1) return { ...readBlocks(""), eol };
  const next = items.filter((_, n) => n !== at);
  if (!at) next[0] = { ...next[0], before: items[0].before };
  return { items: separate(next, eol), tail, eol };
}
