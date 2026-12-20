import { lazy, Suspense, useState } from "react";
import { Copy } from "lucide-react";
import { Emoji, Heading, Modal } from "./components";
import type { Template } from "./operations";
import {
  starterGroups,
  starters,
  type Starter,
  type StarterGroup,
} from "./starters";
const MarkdownPreview = lazy(() => import("./MarkdownPreview"));

const groups = Object.keys(starterGroups) as StarterGroup[];
export function Gallery({
  viewer,
  use,
  save,
}: {
  viewer: boolean;
  use: (t: Template) => void;
  save: (t: Template) => void;
}) {
  const [group, setGroup] = useState<StarterGroup>();
  const [language, setLanguage] = useState<"en" | "pt">(
    () =>
      (localStorage.getItem("near-templates") as "en" | "pt") ||
      (navigator.language.startsWith("pt") ? "pt" : "en"),
  );
  const [open, setOpen] = useState<Starter>();
  const label = (g: StarterGroup) => (language === "pt" ? starterGroups[g] : g);
  // The copy gets its own identity and leaves the gallery's extra field out.
  const copy = ({ group: _, ...t }: Starter): Template => ({
    ...structuredClone(t),
    id: crypto.randomUUID(),
  });
  return (
    <section aria-label="Ready-made templates">
      <div className="gallery-bar">
        <h3>Ready-made</h3>
        <button
          className="display"
          aria-pressed={!group}
          onClick={() => setGroup(undefined)}
        >
          All
        </button>
        {groups.map((g) => (
          <button
            key={g}
            className="display"
            aria-pressed={group === g}
            onClick={() => setGroup(g)}
          >
            {label(g)}
          </button>
        ))}
        <span className="grow" />
        <select
          aria-label="Template language"
          value={language}
          onChange={(e) => {
            const next = e.target.value as "en" | "pt";
            setLanguage(next);
            localStorage.setItem("near-templates", next);
          }}
        >
          <option value="en">English</option>
          <option value="pt">Português</option>
        </select>
      </div>
      <div className="gallery">
        {starters[language]
          .filter((t) => !group || t.group === group)
          .map((t) => (
            <button key={t.id} onClick={() => setOpen(t)}>
              <Emoji value={t.icon!} />
              <strong>{t.name}</strong>
              <small>{t.summary}</small>
              <small>
                {t.kind}
                {t.kind === "Project" && " · " + t.tasks.length + " issues"}
              </small>
            </button>
          ))}
      </div>
      {open && (
        <Modal
          name={open.name}
          style="doc starter-view"
          onClose={() => setOpen(undefined)}
        >
          <Heading name={open.name} close={() => setOpen(undefined)} />
          <div className="pad markdown">
            <Suspense fallback="Loading…">
              <MarkdownPreview
                value={
                  open.description +
                  (open.milestones ?? [])
                    .map(
                      (m) =>
                        "\n\n## " +
                        m +
                        "\n" +
                        open
                          .details!.filter((d) => d.milestone === m)
                          .map((d) => `- **${d.title}.** ${d.description}`)
                          .join("\n"),
                    )
                    .join("")
                }
                people={[]}
              />
            </Suspense>
          </div>
          {!viewer && (
            <footer>
              <button
                onClick={() => {
                  save(copy(open));
                  setOpen(undefined);
                }}
              >
                <Copy size={14} />
                Save to library
              </button>
              <button
                className="primary"
                onClick={() => {
                  use(copy(open));
                  setOpen(undefined);
                }}
              >
                Use this template
              </button>
            </footer>
          )}
        </Modal>
      )}
    </section>
  );
}
