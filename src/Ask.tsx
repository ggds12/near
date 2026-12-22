import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "./components";

type Question = {
  title: string;
  text?: string;
  /** What the button does, as a verb. */
  action: string;
  cancel?: string;
  danger?: boolean;
};
let show: ((q: Question, answer: (yes: boolean) => void) => void) | undefined;

/** A question in NEAR's own window. Escape and a click outside mean no. */
export function ask(question: Question) {
  return new Promise<boolean>((answer) => {
    if (show) show(question, answer);
    else answer(confirm(question.title));
  });
}
export function Asker() {
  const [open, setOpen] = useState<{
    q: Question;
    answer: (yes: boolean) => void;
  }>();
  const main = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    show = (q, answer) => setOpen({ q, answer });
    return () => {
      show = undefined;
    };
  }, []);
  useEffect(() => main.current?.focus(), [open]);
  if (!open) return null;
  const { q, answer } = open;
  const close = (yes: boolean) => {
    setOpen(undefined);
    answer(yes);
  };
  return createPortal(
    <Modal name={q.title} style="ask" onClose={() => close(false)}>
      <h2>{q.title}</h2>
      {q.text && <p>{q.text}</p>}
      <div className="ask-actions">
        <button className="display" onClick={() => close(false)}>
          {q.cancel ?? "Cancel"}
        </button>
        <button
          ref={main}
          className={"primary" + (q.danger ? " danger" : "")}
          onClick={() => close(true)}
        >
          {q.action}
        </button>
      </div>
    </Modal>,
    document.body,
  );
}
