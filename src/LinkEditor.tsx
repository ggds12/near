import { Plus, X } from "lucide-react";
import type { Link } from "./workspace";

// Keep only complete web addresses. Other schemes are never saved.
export function validLinks(links: Link[]) {
  return links
    .map((l) => ({ ...l, url: l.url.trim(), title: l.title.trim() }))
    .filter((l) => /^https?:\/\/\S+$/i.test(l.url))
    .map((l) => ({
      title: l.title || l.url,
      url: l.url,
      ...(l.group?.trim() ? { group: l.group.trim() } : {}),
    }));
}
export function LinkEditor({
  links,
  change,
  grouped = false,
}: {
  links: Link[];
  change: (links: Link[]) => void;
  grouped?: boolean;
}) {
  const set = (n: number, patch: Partial<Link>) =>
    change(links.map((l, i) => (i === n ? { ...l, ...patch } : l)));
  return (
    <div className="rows-editor">
      <span>Links</span>
      {links.map((l, n) => (
        <div key={n}>
          <input
            aria-label={"Link " + (n + 1) + " title"}
            placeholder="Title"
            value={l.title}
            onChange={(e) => set(n, { title: e.target.value })}
          />
          <input
            aria-label={"Link " + (n + 1) + " address"}
            type="url"
            placeholder="https://"
            value={l.url}
            onChange={(e) => set(n, { url: e.target.value })}
          />
          {grouped && (
            <input
              aria-label={"Link " + (n + 1) + " group"}
              placeholder="Group"
              value={l.group ?? ""}
              onChange={(e) => set(n, { group: e.target.value })}
            />
          )}
          <button
            type="button"
            aria-label={"Remove link " + (n + 1)}
            onClick={() => change(links.filter((_, i) => i !== n))}
          >
            <X />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => change([...links, { title: "", url: "" }])}
      >
        <Plus />
        Add link
      </button>
    </div>
  );
}
