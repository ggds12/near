import { useEffect, useRef, useState } from "react";
import { SendHorizontal, SquarePen } from "lucide-react";
import { useAccess } from "./Accounts";
import { endpoint, type Issue, type Workspace } from "./workspace";

const api = endpoint.replace("workspace", "assistant");
type Exchange = {
  question: string;
  answer?: string;
  error?: string;
  included?: number;
  total?: number;
};
const ideas = [
  "What should I work on first today?",
  "Which issues are overdue or blocked?",
  "Summarize the progress of each project",
];
export function Assistant({
  db,
  edit,
  create,
}: {
  db: Workspace;
  edit: (i: Issue) => void;
  create: (values: Partial<Issue>) => void;
}) {
  const { session, viewer } = useAccess();
  const [state, setState] = useState("");
  const [text, setText] = useState("");
  const [log, setLog] = useState<Exchange[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const busy = !!log.length && !log.at(-1)!.answer && !log.at(-1)!.error;
  useEffect(() => {
    fetch(api)
      .then((r) => r.json())
      .then((r) => setState(r.state ?? "unavailable"))
      .catch(() => setState("unavailable"));
  }, []);
  useEffect(() => {
    if (log.length) end.current?.scrollIntoView({ block: "end" });
  }, [log]);
  async function ask(question: string) {
    if (busy || question.trim().length < 2) return;
    setText("");
    const earlier = log;
    setLog([...earlier, { question }]);
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Near-User": String(session.user.id),
        },
        body: JSON.stringify({ question }),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || "Could not answer.");
      setLog([...earlier, { question, ...result }]);
    } catch (e) {
      setLog([
        ...earlier,
        {
          question,
          error: e instanceof Error ? e.message : "Could not answer.",
        },
      ]);
    }
  }
  return (
    <div className="scroll planning ops">
      <div className="plan-content assistant">
        <h2>Ask NEAR</h2>
        <p>
          Answers come from Apple’s model on this Mac, based on this workspace.
          The assistant cannot change anything. Each question is independent,
          and answers can be wrong.
        </p>
        {state === "missing" && (
          <div className="plan-empty">
            The assistant is not installed. Run npm run assistant in the project
            folder and reopen this page.
          </div>
        )}
        {state === "unsupported" && (
          <div className="plan-empty">
            The assistant uses Apple Intelligence, so it needs a Mac. Everything
            else in NEAR works on this computer.
          </div>
        )}
        {state === "unavailable" && (
          <div className="plan-empty">
            Apple Intelligence is not available. Check System Settings on this
            Mac.
          </div>
        )}
        {state === "available" && !log.length && (
          <div className="ideas">
            {ideas.map((i) => (
              <button className="display" key={i} onClick={() => ask(i)}>
                {i}
              </button>
            ))}
          </div>
        )}
        {log.map((x, n) => (
          <article key={n}>
            <strong>{x.question}</strong>
            {x.error ? (
              <p role="alert">{x.error}</p>
            ) : x.answer ? (
              <>
                {/* Plain text only: model output must not create links or HTML. */}
                <div className="answer">
                  {x.answer.split(/(NEA-\d+)/).map((part, j) => {
                    const issue =
                      j % 2 && db.issues.find((i) => "NEA-" + i.id === part);
                    return issue ? (
                      <button
                        key={j}
                        title={issue.title}
                        onClick={() => edit(issue)}
                      >
                        {part}
                      </button>
                    ) : (
                      part
                    );
                  })}
                </div>
                <div className="op-title">
                  <small>
                    Used {x.included} of {x.total} issues
                  </small>
                  {!viewer && (
                    <button
                      onClick={() =>
                        create({
                          title: x.question.slice(0, 120),
                          description: x.answer,
                        })
                      }
                    >
                      <SquarePen size={14} />
                      Draft issue
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p role="status">Thinking…</p>
            )}
          </article>
        ))}
        {state === "available" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(text);
            }}
          >
            <textarea
              aria-label="Question"
              maxLength={600}
              placeholder="Ask about this workspace…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  void ask(text);
                }
              }}
            />
            <button
              className="primary"
              aria-label="Ask"
              disabled={busy || text.trim().length < 2}
            >
              <SendHorizontal size={15} />
            </button>
          </form>
        )}
        <div ref={end} />
      </div>
    </div>
  );
}
