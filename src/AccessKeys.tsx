import { useEffect, useState } from "react";
import { Check, Copy, Plus, Terminal } from "lucide-react";
import { post } from "./access";
import { useAccess } from "./Accounts";

type Key = { id: number; name: string; created: number; used: number | null };
export function AccessKeys() {
  const { session } = useAccess();
  const [keys, setKeys] = useState<Key[]>([]);
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/tokens")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((r) => setKeys(r.tokens))
      .catch(() => setError("Could not load access keys."));
  }, []);
  async function run(input: object) {
    setBusy(true);
    setError("");
    try {
      const result = await post("tokens", input, session.user.id);
      setKeys(result.tokens);
      setSecret(result.secret ?? "");
      setCopied(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <hr />
      <div className="connector-title">
        <Terminal />
        <strong>NEAR MCP</strong>
        <span className="grow" />
        <small>{location.origin}/mcp</small>
      </div>
      <p>
        Agents that send an access key as a Bearer token can read and edit what
        you can: your teams and your personal workspace. GitHub writes are
        excluded.
      </p>
      {keys.map((k) => (
        <div className="member-row" key={k.id}>
          <span className="trim">{k.name}</span>
          <span className="grow" />
          <small>
            {k.used
              ? "Last used " + new Date(k.used).toLocaleString()
              : "Never used"}
          </small>
          <button
            disabled={busy}
            aria-label={"Revoke " + k.name}
            onClick={() => run({ action: "revoke", id: k.id })}
          >
            Revoke
          </button>
        </div>
      ))}
      <form
        className="connector-actions"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          void run({
            action: "create",
            name: new FormData(form).get("name"),
          }).then(() => form.reset());
        }}
      >
        <input
          required
          maxLength={60}
          name="name"
          aria-label="Access key name"
          placeholder="Where you will use it"
          autoComplete="off"
        />
        <button className="primary" disabled={busy}>
          <Plus />
          Create key
        </button>
      </form>
      {secret && (
        <>
          <div className="invite-copy">
            <input
              aria-label="Access key"
              readOnly
              value={secret}
              onFocus={(e) => e.target.select()}
            />
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(secret);
                  setCopied(true);
                } catch {
                  setError("Select and copy the key manually.");
                }
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <small>It is shown once. Treat it like a password.</small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
