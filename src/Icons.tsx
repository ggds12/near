import type { ReactNode } from "react";
// Drawn for NEAR on a 16 unit grid so small icons keep an even stroke.
function glyph(children: ReactNode) {
  return function Glyph({ size = 14 }: { size?: number | string }) {
    return (
      <svg
        className="glyph"
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {children}
      </svg>
    );
  };
}
const solid = { fill: "currentColor", stroke: "none" };
export const InboxIcon = glyph(
  <path d="M2.2 9.4 3.5 4a2 2 0 0 1 2-1.5h5a2 2 0 0 1 2 1.5l1.3 5.4v1.9a2 2 0 0 1-2 2H4.2a2 2 0 0 1-2-2zh3.1a3 3 0 0 0 5.4 0h3.1" />,
);
export const ReviewsIcon = glyph(
  <>
    <circle cx="3.8" cy="3.8" r="1.6" />
    <circle cx="12.2" cy="12.2" r="1.6" />
    <path d="M3.8 5.6v8.2M12.2 10.4V6.7a2.6 2.6 0 0 0-2.6-2.6H8M9.6 2.3 7.8 4.1l1.8 1.8" />
  </>,
);
export const FocusIcon = glyph(
  <>
    <path d="M2.3 5.4V4.3a2 2 0 0 1 2-2h1.1M10.6 2.3h1.1a2 2 0 0 1 2 2v1.1M13.7 10.6v1.1a2 2 0 0 1-2 2h-1.1M5.4 13.7H4.3a2 2 0 0 1-2-2v-1.1" />
    <circle cx="8" cy="8" r="1.7" {...solid} />
  </>,
);
export const DocumentIcon = glyph(
  <path d="M9 2.3H5a2 2 0 0 0-2 2v7.4a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V6.3zv2.5a1.5 1.5 0 0 0 1.5 1.5H13" />,
);
export const AgentIcon = glyph(
  <path d="M3 3.2a.7.7 0 0 1 .9-.8l9.4 3.3a.7.7 0 0 1 0 1.3L8.9 8.8a1 1 0 0 0-.5.4l-2.5 4a.7.7 0 0 1-1.3-.2z" />,
);
export const HomeIcon = glyph(
  <path d="M2.4 7.4a1.5 1.5 0 0 1 .5-1.1l4.1-3.6a1.5 1.5 0 0 1 2 0l4.1 3.6a1.5 1.5 0 0 1 .5 1.1v4.3a2 2 0 0 1-2 2H4.4a2 2 0 0 1-2-2zM6 13.5v-2.8a2 2 0 0 1 4 0v2.8" />,
);
export const InitiativeIcon = glyph(
  <>
    <path d="M4.6 12.9a6 6 0 1 1 6.8 0" />
    <path
      d="M8 7.6 10.9 13.9 8 12.6 5.1 13.9z"
      fill="currentColor"
      strokeWidth="1"
    />
  </>,
);
export const ProjectsIcon = glyph(
  <path d="M7.2 2.3a1.6 1.6 0 0 1 1.6 0l3.9 2.2a1.6 1.6 0 0 1 .8 1.4v4.2a1.6 1.6 0 0 1-.8 1.4l-3.9 2.2a1.6 1.6 0 0 1-1.6 0l-3.9-2.2a1.6 1.6 0 0 1-.8-1.4V5.9a1.6 1.6 0 0 1 .8-1.4zM2.8 5.2 8 8.1l5.2-2.9M8 8.1v5.6" />,
);
export const ViewsIcon = glyph(
  <path d="M7.3 3 2.6 5.4a.6.6 0 0 0 0 1.1l4.7 2.4a1.6 1.6 0 0 0 1.4 0l4.7-2.4a.6.6 0 0 0 0-1.1L8.7 3a1.6 1.6 0 0 0-1.4 0M2.3 10l5 2.6a1.6 1.6 0 0 0 1.4 0l5-2.6" />,
);
export const AutomationIcon = glyph(
  <>
    <ellipse cx="8" cy="8" rx="7" ry="3" transform="rotate(45 8 8)" />
    <ellipse cx="8" cy="8" rx="7" ry="3" transform="rotate(-45 8 8)" />
  </>,
);
export const MoreIcon = glyph(
  <>
    <circle cx="3" cy="8" r="1.4" {...solid} />
    <circle cx="8" cy="8" r="1.4" {...solid} />
    <circle cx="13" cy="8" r="1.4" {...solid} />
  </>,
);
export const IssuesIcon = glyph(
  <>
    <rect x="2" y="2" width="8.4" height="8.4" rx="2.2" />
    <path d="M13 5.9a2 2 0 0 1 1 1.7V12a2 2 0 0 1-2 2H7.6a2 2 0 0 1-1.7-1" />
  </>,
);
export const CycleIcon = glyph(
  <>
    <path d="M10.2 2.4a6 6 0 1 1-2.2-.4" />
    <path
      d="M6.6 5.9v4.2a.4.4 0 0 0 .6.4l3.4-2.1a.4.4 0 0 0 0-.7L7.2 5.5a.4.4 0 0 0-.6.4"
      {...solid}
    />
  </>,
);
export const TriageIcon = glyph(
  <path d="M2.3 5.2V4.3a2 2 0 0 1 2-2h7.4a2 2 0 0 1 2 2v.9M2.3 10.8v.9a2 2 0 0 0 2 2h7.4a2 2 0 0 0 2-2v-.9M2.3 8h6.9M7.4 5.9 9.5 8l-2.1 2.1" />,
);
export const FilterIcon = glyph(
  <path d="M2.2 4.2h11.6M4.5 8h7M6.6 11.8h2.8" />,
);
export const DisplayIcon = glyph(
  <>
    <path d="M1.8 5h6.4M12.4 5h1.8M1.8 11h1.8M7.8 11h6.4" />
    <circle cx="10.3" cy="5" r="1.9" />
    <circle cx="5.7" cy="11" r="1.9" />
  </>,
);
export const PanelIcon = glyph(
  <>
    <rect x="1.8" y="2.8" width="12.4" height="10.4" rx="2.4" />
    <path d="M11 5.6v4.8" />
  </>,
);
export const ComposeIcon = glyph(
  <path d="M13.3 8.6v2.9a2.2 2.2 0 0 1-2.2 2.2H4.5a2.2 2.2 0 0 1-2.2-2.2V4.9a2.2 2.2 0 0 1 2.2-2.2h2.9M6.9 9.1l6.6-6.6" />,
);
export function Caret({ closed = false }: { closed?: boolean }) {
  return (
    <svg
      className="caret"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      style={closed ? { transform: "rotate(-90deg)" } : undefined}
    >
      <path d="M5.4 6.2h5.2a.5.5 0 0 1 .4.8l-2.6 3.4a.5.5 0 0 1-.8 0L5 7a.5.5 0 0 1 .4-.8" />
    </svg>
  );
}
