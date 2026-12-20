// Input masks. Each one is safe to run on a partial value at every keystroke.
const particles = new Set(["da", "das", "de", "di", "do", "dos", "e"]);
export function maskName(value: string) {
  return value
    .replace(/[^\p{L}\p{M}\s'’.-]/gu, "")
    .replace(/\s+/g, " ")
    .trimStart()
    .slice(0, 60)
    .split(" ")
    .map((word, i, words) => {
      const lower = word.toLocaleLowerCase();
      if (i > 0 && i < words.length - 1 && particles.has(lower)) return lower;
      const first = [...word][0] ?? "";
      return first.toLocaleUpperCase() + word.slice(first.length);
    })
    .join(" ");
}
export function maskEmail(value: string) {
  const clean = value
    .trim()
    .toLowerCase()
    .replace(/^mailto:/, "")
    .replace(/[^a-z0-9.!#$%&'*+/=?^_`{|}~@-]/g, "");
  const at = clean.indexOf("@");
  return (
    at < 0
      ? clean
      : clean.slice(0, at + 1) + clean.slice(at + 1).replace(/[^a-z0-9.-]/g, "")
  ).slice(0, 254);
}
export const validEmail = (value: string) =>
  /^[^\s@]+@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(value) &&
  !/(^\.|\.\.|\.@)/.test(value);
const domains = [
  "gmail.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "yahoo.com",
  "proton.me",
];
// The rest of a common domain, offered after the first letter of it.
export function emailTail(value: string) {
  const [user, domain] = value.split("@");
  if (!user || !domain) return "";
  const match = domains.find((d) => d.startsWith(domain) && d !== domain);
  return match ? match.slice(domain.length) : "";
}
