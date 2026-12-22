import {
  Component,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

// NEAR moves in depth. What you open comes nearer, what you leave falls back,
// and the thing you touched stays in sight while the rest changes around it.
// Every animation starts after the new state is on screen, so none delays input.
const ease = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function play(
  el: Element | null | undefined,
  frames: Keyframe[] | PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions = {},
) {
  if (el && !still())
    return el.animate(frames, { duration: 200, easing: ease, ...options });
}
export const approach = (el?: Element | null, duration = 220) =>
  play(el, { opacity: [0, 1], scale: ["0.985", "1"] }, { duration });

// The small reward for moving an issue forward. Done also draws its check.
export function pop(icon?: Element | null) {
  play(
    icon,
    { scale: ["0.5", "1.2", "1"] },
    { duration: 340, easing: "ease-out" },
  );
  if (!icon?.classList.contains("s4")) return;
  play(
    icon,
    {
      borderRadius: ["50%", "50%"],
      boxShadow: [
        "0 0 0 0 color-mix(in srgb, currentColor 60%, transparent)",
        "0 0 0 9px transparent",
      ],
    },
    { duration: 520, easing: "ease-out" },
  );
  play(
    icon.querySelector("path"),
    { strokeDasharray: ["9 9", "9 9"], strokeDashoffset: [9, 0] },
    { duration: 300, delay: 90, fill: "backwards" },
  );
}

// Keeps the last value for a moment after it is cleared, so it can leave.
export function useLeaving<T>(value: T, ms = 120): [T, boolean] {
  const last = useRef(value);
  const [, settle] = useState(0);
  if (value) last.current = value;
  useEffect(() => {
    if (value || !last.current) return;
    const timer = setTimeout(
      () => {
        last.current = value;
        settle((n) => n + 1);
      },
      still() ? 0 : ms,
    );
    return () => clearTimeout(timer);
  }, [!value]);
  return [last.current, !value && !!last.current];
}

// The marker behind the current item is its ::before. CSS alone keeps it in
// the right place; this only makes it travel from the item that had it.
type Shift = Record<"left" | "top" | "right" | "bottom", number>;
export function useGlide<E extends HTMLElement>(
  selector: string,
  duration = 260,
) {
  const box = useRef<E>(null);
  const last = useRef<{ el: Element; shift?: Shift; run?: Animation }>(null);
  useLayoutEffect(() => {
    const el = box.current?.querySelector(selector);
    const before = last.current;
    if (el === before?.el) return;
    last.current = el ? { el } : null;
    if (!el || !before || !box.current!.contains(before.el)) return;
    const from = before.el.getBoundingClientRect();
    const to = el.getBoundingClientRect();
    if (!from.width || !to.width) return;
    // An interrupted marker continues from where it was, not from its target.
    const left =
      before.run?.playState === "running"
        ? 1 - (before.run.effect?.getComputedTiming().progress ?? 1)
        : 0;
    const shift = {} as Shift;
    for (const side of ["left", "top", "right", "bottom"] as const) {
      const gap = from[side] - to[side];
      shift[side] =
        (side === "left" || side === "top" ? gap : -gap) +
        (before.shift?.[side] ?? 0) * left;
    }
    const run = play(
      el,
      Object.fromEntries(
        Object.entries(shift).map(([k, v]) => [k, [v + "px", "0px"]]),
      ),
      { duration, pseudoElement: "::before" },
    );
    last.current = { el, shift, run };
  });
  return box;
}

// A closed dialog leaves the page at once. This picture of it fades instead,
// so nothing waits for the animation and the keyboard is free immediately.
export function fadeCopy(dialog: HTMLElement) {
  if (still() || !dialog.parentElement) return;
  const { left, top, width, height } = dialog.getBoundingClientRect();
  const copy = document.createElement("div");
  copy.className = "dialog-exit " + dialog.className;
  copy.inert = true;
  copy.ariaHidden = "true";
  for (const node of dialog.childNodes) copy.append(node.cloneNode(true));
  // Only a picture: its fields must not answer to labels, ids or radio groups.
  for (const el of copy.querySelectorAll("*")) {
    for (const name of ["id", "name", "aria-label", "role"])
      el.removeAttribute(name);
    if (el instanceof HTMLLabelElement) el.htmlFor = "";
  }
  Object.assign(copy.style, {
    left: left + "px",
    top: top + "px",
    width: width + "px",
    height: height + "px",
  });
  dialog.parentElement.append(copy);
  const inside = dialog.querySelectorAll("*");
  copy.querySelectorAll("*").forEach((el, j) => {
    if (inside[j]?.scrollTop) el.scrollTop = inside[j].scrollTop;
  });
  play(
    copy,
    { opacity: [1, 0], scale: ["1", "0.975"] },
    { duration: 130, easing: "ease-in", fill: "forwards" },
  );
  // A timer, because animations stand still while the window is hidden.
  setTimeout(() => copy.remove(), 130);
}

// Edges light up as the pointer comes near, the idea in the product's name.
// Only cards within reach are touched, once per frame.
const lit = ".board .row, .kpis button, .chart-box, .gallery > button";
const reach = 180;
export function useNearLight() {
  useEffect(() => {
    if (still() || !matchMedia("(hover: hover)").matches) return;
    let frame = 0,
      x = 0,
      y = 0,
      area: Element | null = null;
    let near = new Set<HTMLElement>();
    function draw() {
      frame = 0;
      const next = new Set<HTMLElement>();
      const cards = area?.querySelectorAll<HTMLElement>(lit) ?? [];
      // Boards with hundreds of cards light only the one under the pointer.
      const few =
        cards.length > 240
          ? [document.elementFromPoint(x, y)?.closest<HTMLElement>(lit)]
          : cards;
      const boxes = [...few].map((el) => [el, el?.getBoundingClientRect()]);
      for (const [el, box] of boxes as [HTMLElement, DOMRect][]) {
        if (!box) continue;
        const dx = Math.max(box.left - x, 0, x - box.right);
        const dy = Math.max(box.top - y, 0, y - box.bottom);
        const gap = Math.hypot(dx, dy);
        if (gap > reach) continue;
        next.add(el);
        el.style.setProperty("--x", x - box.left + "px");
        el.style.setProperty("--y", y - box.top + "px");
        el.style.setProperty("--near-by", (1 - gap / reach).toFixed(2));
      }
      for (const el of near)
        if (!next.has(el)) el.style.removeProperty("--near-by");
      near = next;
    }
    function move(e: PointerEvent) {
      x = e.clientX;
      y = e.clientY;
      area = (e.target as Element).closest?.(".scroll") ?? null;
      if (area || near.size) frame ||= requestAnimationFrame(draw);
    }
    addEventListener("pointermove", move, { passive: true });
    return () => {
      removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
}

export type Scene = {
  place: string;
  issue: number;
  // Position of the open issue in the list behind it, or -1.
  spot: number;
  board: boolean;
  // Changes whenever rows are added, removed or reordered.
  rows: string;
};
type Before = {
  title?: DOMRect;
  size?: number;
  rows?: Map<string, { box: DOMRect; group?: string }>;
};
const pieces = (root: Element) =>
  [...root.querySelectorAll<HTMLElement>(".main-pane [data-flip]")].map(
    (el) => ({
      el,
      key: el.dataset.flip!,
      group: el.closest<HTMLElement>("[data-group]")?.dataset.group,
      box: el.getBoundingClientRect(),
    }),
  );
const fontSize = (el: Element) => parseFloat(getComputedStyle(el).fontSize);

// Draws nothing. It compares one screen with the next, and only a class
// component can read positions right before React changes the page.
export class Stage extends Component<{
  scene: Scene;
  root: RefObject<HTMLElement | null>;
}> {
  getSnapshotBeforeUpdate({ scene: a }: Stage["props"]): Before | null {
    const { scene: b } = this.props;
    const root = this.props.root.current;
    if (!root || still()) return null;
    if (a.issue !== b.issue) {
      if (a.issue && b.issue) return {};
      const title = root.querySelector(
        b.issue ? `#issue-${b.issue} .issue-title` : ".issue-page .title-input",
      );
      if (!title) return {};
      return { title: title.getBoundingClientRect(), size: fontSize(title) };
    }
    if (a.place === b.place && a.board === b.board && a.rows !== b.rows)
      return {
        rows: new Map(pieces(root).map(({ key, ...rest }) => [key, rest])),
      };
    return a.place !== b.place || a.board !== b.board ? {} : null;
  }
  componentDidUpdate(
    { scene: a }: Stage["props"],
    _: unknown,
    before: Before | null,
  ) {
    const root = this.props.root.current;
    if (!before || !root) return;
    const { scene: b } = this.props;
    if (a.place !== b.place) {
      play(root.querySelector("h1"), { opacity: [0, 1] });
      approach(root.querySelector(".body"));
    } else if (a.issue !== b.issue) {
      if (!b.issue) this.back(root, a.issue, before);
      else if (a.issue && a.spot >= 0 && b.spot >= 0)
        this.step(root, Math.sign(b.spot - a.spot));
      else this.open(root, before);
    } else if (before.rows) this.settle(root, before.rows);
    else
      root
        .querySelectorAll(".main-pane .group")
        .forEach((el, j) =>
          play(
            el,
            { opacity: [0, 1], translate: ["0 10px", "0 0"] },
            { delay: Math.min(j, 6) * 28, fill: "backwards" },
          ),
        );
  }
  // The title travels from its row to the page, and back again.
  fly(el: Element, line: number, { title, size }: Before) {
    const to = el.getBoundingClientRect();
    if (!title?.width || !to.width) return;
    const x = title.left - to.left;
    const y = title.top + title.height / 2 - (to.top + line / 2);
    play(
      el,
      {
        transformOrigin: [`0 ${line / 2}px`, `0 ${line / 2}px`],
        transform: [
          `translate(${x}px, ${y}px) scale(${size! / fontSize(el)})`,
          "none",
        ],
      },
      { duration: 300 },
    );
  }
  open(root: Element, before: Before) {
    const title = root.querySelector(".issue-page .title-input");
    if (!title || !before.title?.width)
      return approach(root.querySelector(".issue-body"));
    this.fly(title, 34, before);
    for (const el of title.parentElement!.children)
      if (el !== title)
        play(
          el,
          { opacity: [0, 1], translate: ["0 10px", "0 0"] },
          { duration: 240, delay: 110, fill: "backwards" },
        );
    play(
      root.querySelector(".issue-page .properties"),
      { opacity: [0, 1], translate: ["14px 0", "0 0"] },
      { duration: 260 },
    );
  }
  step(root: Element, way: number) {
    play(
      root.querySelector(".issue-column"),
      { opacity: [0, 1], translate: [`0 ${way * 14}px`, "0 0"] },
      { duration: 160 },
    );
  }
  back(root: Element, id: number, before: Before) {
    const row = root.querySelector(`#issue-${id}`);
    const title = row?.querySelector(".issue-title");
    // Board columns clip their cards, so a title could not travel out of one.
    if (!title || row!.closest(".board"))
      return play(root.querySelector(".body"), {
        opacity: [0, 1],
        scale: ["1.012", "1"],
      });
    const line = title.getBoundingClientRect().height;
    const height = innerHeight;
    for (const { el, box } of pieces(root))
      if (el !== row && box.bottom > 0 && box.top < height)
        play(el, { opacity: [0, 1] }, { duration: 180 });
    // Skipped rows also clip what leaves them; this one must let its title out.
    const style = (row as HTMLElement).style;
    style.contentVisibility = "visible";
    setTimeout(() => style.removeProperty("content-visibility"), 300);
    this.fly(title, line, before);
  }
  // Rows slide to their new places instead of jumping.
  settle(root: Element, rows: NonNullable<Before["rows"]>) {
    const view = root.getBoundingClientRect();
    const seen = (box?: DOMRect) =>
      !!box && box.bottom > view.top && box.top < view.bottom;
    const board = this.props.scene.board;
    const limit = view.height / 2;
    const over = { zIndex: 2, backgroundColor: "var(--raised)" };
    for (const { el, key, group, box } of pieces(root)) {
      const old = rows.get(key);
      if (!seen(box) && !seen(old?.box)) continue;
      if (!old) {
        play(el, { opacity: [0, 1], scale: ["0.985", "1"] });
        continue;
      }
      const moved = old.group !== group;
      let x = old.box.left - box.left,
        y = old.box.top - box.top;
      if (moved && board) x = Math.max(-48, Math.min(48, x));
      y = Math.max(-limit, Math.min(limit, y));
      if (Math.abs(x) + Math.abs(y) >= 1)
        play(
          el,
          [
            { translate: `${x}px ${y}px`, ...(moved && over) },
            // Solid until it has almost landed, so no text shows through.
            ...(moved ? [{ ...over, offset: 0.92 }] : []),
            { translate: "0 0", ...(moved && { zIndex: 2 }) },
          ],
          { duration: moved ? 340 : 260 },
        );
      if (moved) pop(el.querySelector(".f-status .status"));
    }
  }
  render() {
    return null;
  }
}
