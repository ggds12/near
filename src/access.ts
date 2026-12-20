export type Role = "owner" | "editor" | "viewer";
export type Person = { id: number; name: string };
export type User = Person & { photo?: string; email: string; primary: boolean };
export type Team = { id: number; name: string; role: Role; icon?: string };
export type Member = Person & { role: Role };
export type Session = { user: User; teams: Team[] };
export type TeamInfo = {
  members: Member[];
  invites: { id: number; role: Role; expires: number }[];
};
export const teamId =
  Number(new URLSearchParams(globalThis.location?.search).get("team")) || 0;
export const teamUrl = (id: number) => "/?team=" + id;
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
