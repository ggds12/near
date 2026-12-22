import { useEffect, useState } from "react";
import { Hash } from "lucide-react";
import { useAccess } from "./Accounts";
import { ask } from "./Ask";
import { endpoint } from "./workspace";

const api = endpoint.replace("workspace", "channels");
const modes = ["Paused", "Status changes", "Created and status changes"];
type Channel = { provider: string; mode: string; result: string };
const help = {
  Slack: [
    "https://hooks.slack.com/services/…",
    "https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/",
  ],
  Discord: [
    "https://discord.com/api/webhooks/…",
    "https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks",
  ],
} as const;
export function Channels() {
  const { session } = useAccess();
  const [list, setList] = useState<Channel[]>();
  const [target, setTarget] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function call(input?: object) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(api, {
        method: input ? "POST" : "GET",
        headers: {
          "X-Near-User": String(session.user.id),
          ...(input ? { "Content-Type": "application/json" } : {}),
        },
        body: input && JSON.stringify(input),
      });
      const value = await r.json();
      if (!r.ok)
        throw new Error(value.error || "Could not update the channel.");
      setList(value);
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not update the channel.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => void call(), []);
  return (
    <>
      <h3>Notifications</h3>
      <p>
        Post issue IDs, titles and statuses to one channel per service. Everyone
        in that channel can read them. Descriptions and comments are never sent.
      </p>
      {(["Slack", "Discord"] as const).map((provider) => {
        const current = list?.find((c) => c.provider === provider);
        const [state, at] = current?.result.split(/ · (?=\d{4}-)/) ?? [];
        return (
          <section className="channel" key={provider} aria-label={provider}>
            <div className="connector-title">
              <Hash />
              <strong>{provider}</strong>
              <span className="grow" />
              {current && (
                <small>{current.mode === "Paused" ? "Paused" : "Active"}</small>
              )}
            </div>
            {current ? (
              <>
                <label className="channel-mode">
                  Send
                  <select
                    aria-label={provider + " notifications"}
                    disabled={busy}
                    value={current.mode}
                    onChange={(e) =>
                      call({ provider, action: "mode", mode: e.target.value })
                    }
                  >
                    {modes.map((m) => (
                      <option key={m} value={m}>
                        {m === "Paused" ? "Nothing (paused)" : m}
                      </option>
                    ))}
                  </select>
                </label>
                {state && (
                  <small>
                    {state}
                    {at && " · " + new Date(at).toLocaleString()}
                  </small>
                )}
                <div className="connector-actions">
                  <button
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await ask({
                          title: "Disconnect " + provider + "?",
                          text: "The saved webhook will be removed.",
                          action: "Disconnect",
                          danger: true,
                        })
                      )
                        void call({ provider, action: "disconnect" });
                    }}
                  >
                    Disconnect
                  </button>
                  <button
                    className="display"
                    disabled={busy}
                    onClick={() => call({ provider, action: "test" })}
                  >
                    Send test message
                  </button>
                </div>
              </>
            ) : (
              <form
                className="connector-actions"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await call({
                      provider,
                      action: "connect",
                      target: target[provider],
                    })
                  )
                    setTarget({ ...target, [provider]: "" });
                }}
              >
                <input
                  type="password"
                  autoComplete="off"
                  required
                  aria-label={provider + " webhook URL"}
                  placeholder={help[provider][0]}
                  value={target[provider] ?? ""}
                  onChange={(e) =>
                    setTarget({ ...target, [provider]: e.target.value })
                  }
                />
                <button
                  className="primary"
                  aria-label={"Connect " + provider}
                  disabled={busy || !list}
                >
                  Connect
                </button>
              </form>
            )}
            {!current && (
              <a
                className="repo"
                href={help[provider][1]}
                target="_blank"
                rel="noreferrer"
              >
                How to create a {provider} webhook
              </a>
            )}
          </section>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
