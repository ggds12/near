import Markdown from "react-markdown";
import gfm from "remark-gfm";
import type { Blockquote, PhrasingContent, Root, RootContent } from "mdast";
import { mentionParts } from "./operations";
import type { Workspace } from "./workspace";

type Parent = Root | Extract<RootContent, { children: unknown[] }>;
const reference = /(?<![\p{L}\p{N}_/-])(NEA-[1-9]\d*)(?![\p{L}\p{N}_-])/gu;
const styled = (name: string, text: string, extra = {}) =>
  ({
    type: "emphasis",
    children: [{ type: "text", value: text }],
    data: { hName: name, hProperties: extra },
  }) as PhrasingContent;

// Turn issue codes into links and names into mentions, outside code and links.
function connect(node: Parent, people: Workspace["people"]) {
  const next: unknown[] = [];
  for (const child of node.children as RootContent[]) {
    if (child.type === "text") {
      mentionParts(child.value, people).forEach((part, n) => {
        if (n % 2) return next.push(styled("mark", part));
        part.split(reference).forEach((bit, m) => {
          if (m % 2)
            next.push({
              type: "link",
              url: "#issue-" + bit.slice(4),
              children: [{ type: "text", value: bit }],
            });
          else if (bit) next.push({ type: "text", value: bit });
        });
      });
      continue;
    }
    if ("children" in child && !["link", "linkReference"].includes(child.type))
      connect(child as Parent, people);
    if (child.type === "blockquote") callout(child);
    next.push(child);
  }
  (node as { children: unknown[] }).children = next;
}
const callouts = ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"];
function callout(quote: Blockquote) {
  const lead = quote.children[0];
  const first = lead?.type === "paragraph" ? lead.children[0] : undefined;
  if (first?.type !== "text") return;
  const kind = /^\[!(\w+)\]\s*/.exec(first.value);
  if (!kind || !callouts.includes(kind[1])) return;
  first.value = first.value.slice(kind[0].length);
  quote.data = {
    hName: "div",
    hProperties: { className: ["callout", kind[1].toLowerCase()] },
  };
}
export default function MarkdownPreview({
  value,
  people = [],
}: {
  value: string;
  people?: Workspace["people"];
}) {
  return (
    <Markdown
      remarkPlugins={[gfm, () => (tree: Root) => connect(tree, people)]}
      skipHtml
      components={{
        img: ({ alt }) => <span>{alt || "Image"}</span>,
        a: ({ href, children }) =>
          /^https?:\/\//i.test(href || "") ? (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ) : /^#issue-\d+$/.test(href || "") ? (
            <a href={href}>{children}</a>
          ) : (
            <span>{children}</span>
          ),
      }}
    >
      {value || "*No content yet*"}
    </Markdown>
  );
}
