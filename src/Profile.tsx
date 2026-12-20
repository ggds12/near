import { useEffect, useRef, useState } from "react";
import { useAccess } from "./Accounts";
import { photo } from "./image";

async function send(user: number, input: object) {
  const r = await fetch("/api/profile", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Near-User": String(user),
    },
    body: JSON.stringify(input),
  });
  const value = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(value.error || "Could not save your profile.");
  return value;
}
export function Profile() {
  const { user } = useAccess().session;
  const [name, setName] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  async function save(data: () => Promise<object> | object) {
    setBusy(true);
    setError("");
    try {
      await send(user.id, await data());
      // The name and photo appear across the app, so load the new session.
      location.reload();
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof DOMException
          ? "Choose a PNG, JPEG or WebP image."
          : e instanceof Error
            ? e.message
            : "Could not save your profile.",
      );
    }
  }
  return (
    <div className="scroll settings-page">
      <div className="settings-column">
        <h2>Profile</h2>
        <div className="card">
          <div className="setting">
            <span>Profile picture</span>
            <input
              ref={input}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Profile picture file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  void save(async () => ({
                    action: "photo",
                    photo: await photo(file),
                  }));
              }}
            />
            {user.photo && (
              <button
                disabled={busy}
                onClick={() => save(() => ({ action: "photo", photo: null }))}
              >
                Remove
              </button>
            )}
            <button
              className="photo-button"
              aria-label="Change profile picture"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {user.photo ? (
                <img className="avatar" alt="" src={user.photo} />
              ) : (
                <span className="initials">{user.name[0]}</span>
              )}
            </button>
          </div>
          <div className="setting">
            <span>Email</span>
            <span className="muted trim">{user.email}</span>
          </div>
          <form
            className="setting"
            onSubmit={(e) => {
              e.preventDefault();
              void save(() => ({ action: "name", name }));
            }}
          >
            <span>
              Display name
              <small>
                Shown on issues, comments and mentions in your teams
              </small>
            </span>
            <input
              aria-label="Display name"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              className="primary"
              disabled={busy || !name.trim() || name.trim() === user.name}
            >
              Update
            </button>
          </form>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
export function Security() {
  const { user } = useAccess().session;
  const [sessions, setSessions] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/profile", { headers: { "X-Near-User": String(user.id) } })
      .then((r) => r.json())
      .then((r) => setSessions(r.sessions ?? 0))
      .catch(() => {});
  }, []);
  async function run(input: object, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setSessions((await send(user.id, input)).sessions);
      setMessage(success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="scroll settings-page">
      <div className="settings-column">
        <h2>Security &amp; access</h2>
        <h3>Sessions</h3>
        <div className="card">
          <div className="setting">
            <span>
              {sessions === 1
                ? "1 active session"
                : sessions + " active sessions"}
              <small>Browsers and apps signed in to your account</small>
            </span>
            <button
              className="display"
              disabled={busy || sessions < 2}
              onClick={() =>
                run({ action: "sessions" }, "Other sessions were signed out.")
              }
            >
              Sign out other sessions
            </button>
          </div>
        </div>
        <h3>Password</h3>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const { current, next, again } = Object.fromEntries(
              new FormData(form),
            );
            if (next !== again) {
              setMessage("");
              setError("The new passwords do not match.");
              return;
            }
            if (
              await run(
                { action: "password", current, next },
                "Password changed. Other sessions were signed out.",
              )
            )
              form.reset();
          }}
        >
          {(
            [
              ["current", "Current password", "current-password"],
              ["next", "New password", "new-password"],
              ["again", "Confirm new password", "new-password"],
            ] as const
          ).map(([name, label, complete]) => (
            <label className="setting" key={name}>
              <span>{label}</span>
              <input
                type="password"
                name={name}
                required
                minLength={name === "current" ? undefined : 10}
                maxLength={256}
                autoComplete={complete}
              />
            </label>
          ))}
          <div className="setting">
            <small>At least 10 characters</small>
            <button className="primary" disabled={busy}>
              Change password
            </button>
          </div>
        </form>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
