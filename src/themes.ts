// Each palette is five published colours; every other shade derives from them.
type Palette = {
  id: string;
  name: string;
  bg: string;
  surface: string;
  primary: string;
  accent: string;
  text: string;
};
// "10 palettes to theme your next app", by Polymet:
// https://x.com/polymetai/status/2133610446536011896
export const palettes: Palette[] = (
  [
    ["Ember", "#140e0b", "#221813", "#ff6a1a", "#ffc46b", "#fbf1e8"],
    ["Tide", "#eef5f7", "#ffffff", "#1f5bd8", "#2ec4b6", "#0d1b2a"],
    ["Moss", "#0f1511", "#1a231c", "#a3e35f", "#f2d366", "#eef4ea"],
    ["Clay", "#f7f1e8", "#fffcf7", "#c2410c", "#2f6e5e", "#1e1a16"],
    ["Dusk", "#16112a", "#231b3f", "#9277ff", "#ff7eb8", "#f4efff"],
    ["Fern", "#edf6ef", "#fbfefb", "#0b7a52", "#93e9c0", "#0d1f16"],
    ["Cherry", "#170b0f", "#27141b", "#ff3355", "#ffb3bf", "#fff0f3"],
    ["Saffron", "#fff8e5", "#fffdf7", "#eca400", "#2b3990", "#221b0e"],
    ["Abyss", "#06111b", "#0e1d2b", "#22c7ee", "#ff8a78", "#e7f7fb"],
    ["Bloom", "#fff1f6", "#ffffff", "#d92a75", "#ff9b42", "#2b0f1e"],
  ] as const
).map(([name, bg, surface, primary, accent, text]) => ({
  id: name.toLowerCase(),
  name,
  bg,
  surface,
  primary,
  accent,
  text,
}));
// The two built-in themes live in style.css; these values only draw previews.
const builtIn = [
  {
    id: "dark",
    name: "Dark",
    preview: {
      "--base": "#000000",
      "--bg": "#0a0a0c",
      "--border": "#1f1f24",
      "--side-selected": "#1d1d22",
      "--faint": "#5b5c66",
      "--text": "#e6e6ea",
      "--accent": "#5b67f0",
      "--tint-ink": "#aab1ff",
    },
  },
  {
    id: "light",
    name: "Light",
    preview: {
      "--base": "#efeff0",
      "--bg": "#f9f9fa",
      "--border": "#e2e2e2",
      "--side-selected": "#e1e1e3",
      "--faint": "#a3a3a8",
      "--text": "#2f2f31",
      "--accent": "#5b67f0",
      "--tint-ink": "#8a83ef",
    },
  },
];
const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function mix(a: string, b: string, amount: number) {
  const to = channels(b);
  return (
    "#" +
    channels(a)
      .map((v, i) =>
        Math.round(v + (to[i] - v) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
/** Moves a colour towards the text colour only as far as legibility needs. */
function legible(color: string, text: string, on: string, ratio: number) {
  for (let i = 0; i < 20; i++) {
    const next = mix(color, text, i / 20);
    if (contrast(next, on) >= ratio) return next;
  }
  return text;
}
export const isLight = (p: Palette) => luminance(p.bg) > 0.4;

export function shades(p: Palette): Record<string, string> {
  const light = isLight(p);
  const { text, surface } = p;
  const page = mix(p.bg, surface, light ? 0.75 : 0.4);
  const over = (amount: number) => mix(p.bg, text, amount);
  const lift = (amount: number) => mix(surface, text, amount);
  const ink = (color: string, ratio: number) =>
    legible(color, text, page, ratio);
  const dim = legible(over(0.6), text, over(0.1), 4.5);
  return {
    "--base": p.bg,
    "--bg": page,
    "--well": mix(p.bg, surface, light ? 0.4 : 0.2),
    "--layer": surface,
    "--panel": light ? surface : lift(0.025),
    "--control": light ? surface : lift(0.015),
    "--raised": lift(light ? 0.05 : 0.08),
    "--side-dim": dim,
    "--side-hover": over(0.045),
    "--side-selected": over(light ? 0.075 : 0.1),
    "--tab-selected": lift(light ? 0.08 : 0.1),
    "--hover": text + "0b",
    "--selected": text + "17",
    "--border": over(0.1),
    "--line": over(0.07),
    "--outline": over(0.15),
    "--chip": lift(0.08),
    "--edge": over(0.21),
    "--strong": light ? text : mix(text, "#ffffff", 0.6),
    "--text": mix(text, p.bg, 0.07),
    "--dim": dim,
    "--muted": dim,
    "--faint": over(light ? 0.42 : 0.36),
    "--accent": p.primary,
    "--on-accent": [text, p.bg, "#ffffff"].reduce((a, b) =>
      contrast(b, p.primary) > contrast(a, p.primary) ? b : a,
    ),
    "--accent-ink": ink(p.primary, 4.5),
    "--focus": ink(p.primary, 3),
    "--done": ink(p.primary, 3),
    "--mark": ink(p.primary, 3),
    "--series": ink(p.primary, 3),
    "--second": ink(p.accent, 3),
    "--tint": mix(p.bg, p.accent, 0.2),
    "--tint-edge": mix(p.bg, p.accent, 0.38),
    "--tint-ink": ink(p.accent, 3),
  };
}

export const themes: {
  id: string;
  name: string;
  preview: Record<string, string>;
}[] = [
  ...builtIn,
  ...palettes.map((p) => ({
    id: p.id,
    name: p.name,
    preview: { ...shades(p), "--tint-ink": p.accent },
  })),
];

export const accents = ["#5b67f0", "#1672bf", "#167762", "#ac4a6b", "#a35a18"];
const prefix = (user: number) => "appearance-" + user;
const themeKey = (user: number) => "nearTheme-" + user;
export function savedAccent(user: number) {
  const value = localStorage.getItem(prefix(user) + "accent");
  return value && accents.includes(value) ? value : accents[0];
}
export function savedTheme(user: number) {
  const value = localStorage.getItem(themeKey(user)) || localStorage.nearTheme;
  return themes.some((t) => t.id === value) ? (value as string) : "dark";
}
export const saveTheme = (user: number, id: string) =>
  localStorage.setItem(themeKey(user), id);

const derived = Object.keys(shades(palettes[0]));
export function applyTheme(user: number) {
  const root = document.documentElement;
  const id = savedTheme(user);
  const palette = palettes.find((p) => p.id === id);
  for (const name of derived) root.style.removeProperty(name);
  if (palette)
    for (const [name, value] of Object.entries(shades(palette)))
      root.style.setProperty(name, value);
  else root.style.setProperty("--accent", savedAccent(user));
  // Rules that only care about light or dark keep reading data-theme.
  root.dataset.theme = palette ? (isLight(palette) ? "light" : "dark") : id;
  root.dataset.palette = id;
  root.dataset.density =
    localStorage.getItem(prefix(user) + "density") || "Comfortable";
  document.body.style.background = "var(--base)";
  const base = getComputedStyle(root).getPropertyValue("--base");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", base);
  // index.html paints this first, so opening NEAR never flashes another theme.
  localStorage.nearBase = base;
}
