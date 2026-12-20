// Hoops of different sizes that all meet at one point: things drawn near.
// `hoops` is the single source for the flat mark and the 3D sign-in scene:
// [radius, distance from the centre towards the meeting point] on a 32 grid.
export const hoops = [
  [15, 0],
  [11.9, 2.5],
  [9.5, 4.3],
  [6.5, 6.7],
  [4.2, 8.4],
] as const;
const circle = ([r, offset]: readonly [number, number]) => {
  const at = +(16 + offset * Math.SQRT1_2).toFixed(2);
  return `M${+(at - r).toFixed(2)} ${at}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
};
const outer = circle(hoops[0]) + circle(hoops[1]);
const inner = circle(hoops[2]) + circle(hoops[3]);
const core = circle(hoops[4]);
export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg
      className="mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      fillRule="evenodd"
      aria-hidden="true"
    >
      <path className="hoop-a" d={outer} />
      <path className="hoop-b" d={inner} />
      <path className="hoop-c" d={core} />
    </svg>
  );
}
