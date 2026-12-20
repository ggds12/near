import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import { themes } from "./themes";

export function ThemePicker({
  theme,
  choose,
}: {
  theme: string;
  choose: (id: string, from?: Element) => void;
}) {
  return (
    <fieldset className="themes">
      <legend>
        Interface theme
        <small>Saved in this browser for your account</small>
      </legend>
      {themes.map((t) => (
        <label key={t.id} style={t.preview as CSSProperties}>
          <input
            type="radio"
            name="theme"
            checked={theme === t.id}
            onChange={(e) => choose(t.id, e.currentTarget.parentElement!)}
          />
          <span className="theme-art" aria-hidden="true">
            <span className="theme-side">
              <b />
              <i />
              <i className="on" />
              <i />
            </span>
            <span className="theme-page">
              <i />
              <i />
              <i />
              <em />
            </span>
            <span className="theme-tick">
              <Check />
            </span>
          </span>
          <span className="theme-name">{t.name}</span>
        </label>
      ))}
    </fieldset>
  );
}
