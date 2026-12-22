export type Role = "owner" | "editor" | "viewer";
export type Person = { id: number; name: string };
export type User = Person & { photo?: string; email: string; primary: boolean };
export type Team = { id: number; name: string; role: Role; icon?: string };
export type Member = Person & { role: Role };
export type Session = { user: User; teams: Team[]; cloud?: boolean };
export type TeamInfo = {
  members: Member[];
  invites: { id: number; role: Role; expires: number }[];
};
export const teamId =
  Number(new URLSearchParams(globalThis.location?.search).get("team")) || 0;
export const teamUrl = (id: number) => "/?team=" + id;
/** Invitations travel after the # so they never reach a server log. */
export const inviteCode = () =>
  globalThis.location?.hash.startsWith("#invite=")
    ? location.hash.slice(8)
    : "";
export const inviteLink = (code: string) =>
  location.origin + "/#invite=" + code;
const lastTeam = (user: number) => "near.team." + user;
export function rememberSpace(user: number) {
  localStorage.setItem(lastTeam(user), String(teamId));
}
/** In the cloud the work lives in teams, so NEAR opens the last one used. */
export function landing({ user, teams }: Session) {
  const query = new URLSearchParams(location.search);
  if (query.has("team") || query.has("space")) return;
  const last = localStorage.getItem(lastTeam(user.id));
  if (last === "0") return;
  const team = teams.find((t) => String(t.id) === last) ?? teams.at(-1);
  return team && teamUrl(team.id) + location.hash;
}
export async function post(path: string, input: object, user?: number) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(user ? { "X-Near-User": String(user) } : {}),
    },
    body: JSON.stringify(input),
  });
  const value = await response.json();
  if (!response.ok)
    throw new Error(value.error || "Could not complete the request.");
  return value;
}
