import { useRef, useState, type ReactNode } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Emoji } from "./components";
import { square } from "./image";

const suggestions =
  "🚀 💡 🎯 ⚡ 🔥 ✨ 🛠️ 🧪 🐛 🎨 📱 💻 🌐 ☁️ 🔒 🤖 📈 💰 🛒 💼 🤝 📣 📚 📝 📅 💬 🎧 🎬 📷 🎮 🏠 🏥 🎓 ⚖️ 🍔 ☕ 🌱 🐾 ⭐ ❤️".split(
    " ",
  );

/** Choose a photo, logo or emoji for a team or project. */
export function IconPicker({
  label,
  value,
  fallback,
  change,
}: {
  label: string;
  value?: string;
  fallback: ReactNode;
  change: (value: string | undefined) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const image = value?.startsWith("data:");
  function choose(next: string | undefined) {
    change(next);
    setError("");
    panel.current?.hidePopover();
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-button"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => {
          const box = button.current!.getBoundingClientRect();
          const el = panel.current!;
          el.togglePopover();
          el.style.left =
            Math.max(8, Math.min(box.left, innerWidth - el.offsetWidth - 8)) +
            "px";
          const below = box.bottom + 6;
          el.style.top =
            (below + el.offsetHeight > innerHeight - 8
              ? Math.max(8, box.top - el.offsetHeight - 6)
              : below) + "px";
        }}
      >
        {value ? <Emoji value={value} /> : fallback}
        <ImagePlus className="icon-edit" aria-hidden="true" />
      </button>
      <div
        ref={panel}
        popover="auto"
        role="dialog"
        aria-label={label}
        className="icon-panel"
      >
        <div className="icon-actions">
          <button
            type="button"
            className="primary"
            onClick={() => input.current?.click()}
          >
            <ImagePlus size={14} />
            Upload image
          </button>
          {value && (
            <button type="button" onClick={() => choose(undefined)}>
              <Trash2 size={14} />
              Remove
            </button>
          )}
        </div>
        <input
          ref={input}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          aria-label="Image file"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              choose(await square(file));
            } catch {
              setError("Choose a PNG, JPEG, WebP or GIF image.");
            }
          }}
        />
        {error && <small role="alert">{error}</small>}
        <div className="icon-grid">
          {suggestions.map((e) => (
            <button
              type="button"
              key={e}
              aria-label={"Use " + e}
              aria-pressed={e === value}
              onClick={() => choose(e)}
            >
              {e}
            </button>
          ))}
        </div>
        <input
          aria-label="Icon"
          maxLength={16}
          placeholder="Or type any emoji"
          value={image ? "" : (value ?? "")}
          onChange={(e) => change(e.target.value.trim() || undefined)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            panel.current?.hidePopover();
          }}
        />
      </div>
    </>
  );
}
