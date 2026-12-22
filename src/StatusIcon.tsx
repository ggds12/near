import { useLayoutEffect, useRef } from "react";
import { pop } from "./motion";
import { statuses } from "./workspace";
// Original geometry drawn for NEAR: a ring whose fill shows progress.
export function Status({ value }: { value: string }) {
  const n = statuses.indexOf(value);
  const fill = [50, 75, 0, 0][n] ?? 100;
  const icon = useRef<SVGSVGElement>(null);
  const last = useRef(value);
  useLayoutEffect(() => {
    if (last.current !== value) pop(icon.current);
    last.current = value;
  }, [value]);
  return (
    <svg
      ref={icon}
      className={"status s" + n}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      {n < 4 ? (
        <>
          <circle
            cx="7"
            cy="7"
            r="6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray={n === 3 ? "1.6 1.54" : undefined}
          />
          {fill > 0 && (
            <circle
              cx="7"
              cy="7"
              r="1.75"
              stroke="currentColor"
              strokeWidth="3.5"
              pathLength="100"
              strokeDasharray={fill + " 100"}
              transform="rotate(-90 7 7)"
            />
          )}
        </>
      ) : (
        <>
          <circle cx="7" cy="7" r="6.75" fill="currentColor" />
          <path
            d={n === 4 ? "M4.2 7.2 6.2 9.2 9.9 5.2" : "M5 5 9 9M9 5 5 9"}
            stroke="var(--bg)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
