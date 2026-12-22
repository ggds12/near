import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { LockKeyhole } from "lucide-react";
import { inviteCode, post } from "./access";
import type { AuthScene } from "./AuthScene";
import { Mark } from "./Mark";
import { emailTail, maskEmail, maskName, validEmail } from "./masks";

const minimum = 10;

function Words({ text }: { text: string }) {
  return text.split(" ").map((word, i) => (
    <span key={i}>
      {i > 0 && " "}
      <span className="word">
        <span style={{ animationDelay: `${i * 70}ms` }}>{word}</span>
      </span>
    </span>
  ));
}
/** Runs a mask on every keystroke and keeps the caret where the person left it. */
function useMask(mask: (value: string) => string) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number>(undefined);
  const [value, setValue] = useState("");
  useLayoutEffect(() => {
    if (caret.current === undefined || document.activeElement !== input.current)
      return;
    input.current!.setSelectionRange(caret.current, caret.current);
    caret.current = undefined;
  });
  function read(el: HTMLInputElement, composing = false) {
    // Accents and other composed letters are masked once they are complete.
    if (composing) return setValue(el.value);
    caret.current = mask(
      el.value.slice(0, el.selectionStart ?? el.value.length),
    ).length;
    setValue(mask(el.value));
  }
  return {
    value,
    setValue,
    input,
    bind: {
      ref: input,
      value,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
        read(e.target, (e.nativeEvent as InputEvent).isComposing),
      onCompositionEnd: (e: React.CompositionEvent<HTMLInputElement>) =>
        read(e.currentTarget),
    },
  };
}
function Field({
  id,
  label,
  bad,
  note,
  children,
}: {
  id: string;
  label: string;
  bad?: boolean;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="field" data-bad={bad || undefined}>
      <div className="field-top">
        <label htmlFor={id}>{label}</label>
        {note}
      </div>
      <div className="field-box">{children}</div>
    </div>
  );
}
function Tick({ on }: { on: boolean }) {
  return (
    <svg className="tick" data-on={on || undefined} viewBox="0 0 16 16">
      <path d="M3.5 8.4l3 3 6-6.6" pathLength="1" />
    </svg>
  );
}

export function SignIn({ first, cloud }: { first: boolean; cloud: boolean }) {
  const [code, setCode] = useState(inviteCode);
  const [signup, setSignup] = useState(first || !!code);
  const [error, setError] = useState<{ text: string; at?: string }>();
  const [stage, setStage] = useState<"idle" | "busy" | "done">("idle");
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const [flat, setFlat] = useState(false);
  const [live, setLive] = useState(false);
  const name = useMask(maskName);
  const email = useMask(maskEmail);
  const password = useRef<HTMLInputElement>(null);
  const [secret, setSecret] = useState("");
  const [slide, setSlide] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<AuthScene>(undefined);

  useEffect(() => {
    let gone = false;
    import("./AuthScene")
      .then((m) => {
        if (!gone)
          scene.current = m.createScene(canvas.current!, () => setLive(true));
      })
      .catch(() => {
        setFlat(true);
        setLive(true);
      });
    // A fine pointer means a keyboard is at hand; phones would open theirs.
    if (matchMedia("(pointer: fine)").matches)
      document.getElementById(signup ? "auth-name" : "auth-email")?.focus();
    return () => {
      gone = true;
      scene.current?.dispose();
    };
  }, []);

  const mailOk = validEmail(email.value);
  const tail = emailTail(email.value);
  const filled = Math.min(1, [...secret].length / minimum);
  useEffect(() => {
    if (error) return;
    const ready = mailOk && (!signup || name.value.trim().length > 0);
    scene.current?.progress(ready ? 1 : 0, filled);
  }, [mailOk, filled, signup, name.value, error]);

  // Dots are drawn over the field, one fixed step each, so the native caret
  // and selection still line up with them.
  const [spacing, setSpacing] = useState(0);
  useEffect(() => {
    void document.fonts.ready.then(() => {
      const pen = document.createElement("canvas").getContext("2d");
      if (!pen || !password.current) return;
      pen.font = getComputedStyle(password.current).font;
      setSpacing(11 - pen.measureText("•").width);
    });
  }, []);
  useLayoutEffect(() => setSlide(password.current?.scrollLeft ?? 0), [secret]);

  function fail(text: string, at?: string) {
    setError({ text, at });
    setStage("idle");
    scene.current?.error();
    if (at) document.getElementById(at)?.focus();
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (stage !== "idle") return;
    // Read the fields themselves: password managers may skip change events.
    const data = new FormData(e.currentTarget);
    const values = {
      email: maskEmail(String(data.get("email"))),
      password: String(data.get("password")),
      ...(signup && { name: maskName(String(data.get("name"))).trim() }),
      ...(signup && code.trim() && { code: code.trim() }),
    };
    if (signup && cloud && !code.trim())
      return fail("Enter your invitation code.", "auth-code");
    if (signup && !values.name) return fail("Enter your name.", "auth-name");
    if (!validEmail(values.email))
      return fail("Enter a valid email address.", "auth-email");
    if (!values.password) return fail("Enter your password.", "auth-password");
    if (signup && values.password.length < minimum)
      return fail(`Use at least ${minimum} characters.`, "auth-password");
    setStage("busy");
    setError(undefined);
    try {
      await post("session", {
        ...values,
        action: signup ? "register" : "login",
      });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Unable to sign in.");
    }
    setStage("done");
    await scene.current?.dive();
    try {
      sessionStorage.setItem("near.arriving", "1");
    } catch {
      // Private windows may refuse storage; only the entrance is lost.
    }
    // A new account has used its invitation. An existing one still has to join.
    if (signup) history.replaceState(null, "", "/");
    location.reload();
  }
  const caption =
    stage === "busy"
      ? "Please wait…"
      : stage === "done"
        ? "Welcome"
        : signup
          ? "Create account"
          : "Sign in";
  const title = signup
    ? first
      ? "Set up NEAR"
      : "Create your account"
    : "Welcome back";
  return (
    <div
      className="auth-page cinema"
      data-stage={stage}
      data-flat={flat}
      data-live={live}
    >
      <canvas ref={canvas} aria-hidden="true" />
      {flat && (
        <div className="flat-mark">
          <Mark size={420} />
        </div>
      )}
      <div className="scrim" />
      <div className="auth-mark">
        <Mark size={22} />
        NEAR
      </div>
      <div className="auth-box" role="main">
        <h1 key={title} aria-label={title}>
          <Words text={title} />
        </h1>
        <p key={signup ? "up" : "in"}>
          {first
            ? "The first account on this computer owns the existing personal workspace, GitHub connection and local MCP access."
            : signup
              ? cloud
                ? "You need an invitation to join this NEAR."
                : "Create a private workspace on this computer."
              : cloud
                ? "Sign in to your workspace."
                : "Sign in to your local workspace."}
        </p>
        <form
          noValidate
          onSubmit={submit}
          onFocus={(e) =>
            scene.current?.focus(
              (e.target as Element as HTMLInputElement).name ?? "",
            )
          }
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget))
              scene.current?.focus("");
          }}
          onInput={() => {
            setError(undefined);
            scene.current?.key();
          }}
        >
          <div className="fold" data-open={signup} inert={!signup}>
            <div>
              <Field
                id="auth-name"
                label="Display name"
                bad={error?.at === "auth-name"}
              >
                <input
                  id="auth-name"
                  name="name"
                  disabled={!signup}
                  placeholder="Your name"
                  autoComplete="name"
                  autoCapitalize="words"
                  spellCheck={false}
                  aria-invalid={error?.at === "auth-name"}
                  {...name.bind}
                />
                <Tick on={name.value.trim().length > 1} />
              </Field>
            </div>
          </div>
          {cloud && (
            <div className="fold" data-open={signup} inert={!signup}>
              <div>
                <Field
                  id="auth-code"
                  label="Invitation"
                  bad={error?.at === "auth-code"}
                >
                  <input
                    id="auth-code"
                    disabled={!signup}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Invitation code or link"
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-invalid={error?.at === "auth-code"}
                  />
                  <Tick on={code.trim().length > 20} />
                </Field>
              </div>
            </div>
          )}
          <Field id="auth-email" label="Email" bad={error?.at === "auth-email"}>
            <input
              id="auth-email"
              name="email"
              inputMode="email"
              placeholder="you@example.com"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={error?.at === "auth-email"}
              {...email.bind}
              onKeyDown={(e) => {
                const el = e.currentTarget;
                if (!tail || el.selectionStart !== el.value.length) return;
                // Tab also moves on to the password, as it always does.
                if (e.key === "ArrowRight" || (e.key === "Tab" && !e.shiftKey))
                  email.setValue(email.value + tail);
              }}
            />
            {tail && (
              <span className="ghost" aria-hidden="true">
                <i>{email.value}</i>
                {tail}
                <kbd>tab</kbd>
              </span>
            )}
            <Tick on={mailOk && !tail} />
          </Field>
          <Field
            id="auth-password"
            label="Password"
            bad={error?.at === "auth-password"}
            note={
              caps ? (
                <em id="auth-hint">Caps Lock is on</em>
              ) : signup && secret ? (
                <em id="auth-hint" data-ok={filled === 1 || undefined}>
                  {filled === 1
                    ? "Long enough"
                    : `${[...secret].length} of ${minimum} characters`}
                </em>
              ) : null
            }
          >
            <input
              id="auth-password"
              ref={password}
              name="password"
              type={shown ? "text" : "password"}
              maxLength={256}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              onSelect={(e) => setSlide(e.currentTarget.scrollLeft)}
              onScroll={(e) => setSlide(e.currentTarget.scrollLeft)}
              onKeyDown={(e) => setCaps(e.getModifierState("CapsLock"))}
              onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
              onBlur={() => setCaps(false)}
              className={!shown && secret ? "veiled" : undefined}
              style={!shown && secret ? { letterSpacing: spacing } : undefined}
              placeholder={
                signup ? `At least ${minimum} characters` : "Your password"
              }
              autoComplete={signup ? "new-password" : "current-password"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={error?.at === "auth-password"}
              aria-describedby="auth-hint"
            />
            {!shown && secret && (
              <span className="dots" aria-hidden="true">
                <span style={{ transform: `translateX(${-slide}px)` }}>
                  {Array.from(secret.slice(0, 256), (_, i) => (
                    <i key={i} />
                  ))}
                </span>
              </span>
            )}
            <button
              type="button"
              className="eye"
              aria-label={shown ? "Hide characters" : "Show characters"}
              data-open={shown}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShown(!shown)}
            >
              <svg viewBox="0 0 20 20">
                <path
                  className="lid"
                  d="M2.5 10c2-3.3 4.5-5 7.5-5s5.500 1.700 7.500 5c-2 3.300-4.500 5-7.500 5s-5.500-1.700-7.500-5z"
                />
                <circle cx="10" cy="10" r="2.300" />
                <path
                  className="lashes"
                  d="M2.500 9c2 3 4.500 4.500 7.500 4.500s5.500-1.500 7.500-4.500M4.800 11.800l-1.300 1.700M8.300 13.300l-.5 2M11.700 13.300l.5 2M15.200 11.800l1.300 1.700"
                />
              </svg>
            </button>
            {signup && (
              <span
                className="meter"
                aria-hidden="true"
                style={{ transform: `scaleX(${filled})` }}
                data-ok={filled === 1 || undefined}
              />
            )}
          </Field>
          <div className="fold" data-open={!!error}>
            <div>{error && <span role="alert">{error.text}</span>}</div>
          </div>
          <button
            className="ignite"
            aria-disabled={stage !== "idle"}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const x = (e.clientX - box.left) / box.width,
                y = (e.clientY - box.top) / box.height;
              e.currentTarget.style.setProperty("--x", String(x));
              e.currentTarget.style.setProperty("--y", String(y));
            }}
          >
            {/* Only the face moves, so the clickable area stays put. */}
            <span className="face">
              <span className="light" />
              <span className="spin">
                <Mark size={22} />
              </span>
              <span className="roll" key={caption}>
                <span>{caption}</span>
                <span aria-hidden="true">{caption}</span>
              </span>
            </span>
          </button>
        </form>
        {!first && (
          <button
            className="auth-switch"
            onClick={() => {
              // Focus moves within the click: later, it could take a password
              // that is already being typed into the visible name field.
              flushSync(() => {
                setSignup(!signup);
                setError(undefined);
              });
              scene.current?.key();
              document
                .getElementById(signup ? "auth-email" : "auth-name")
                ?.focus({ preventScroll: true });
            }}
          >
            <span>
              {signup ? "Already registered? Sign in" : "Create an account"}
            </span>
          </button>
        )}
        <small>
          <LockKeyhole size={12} />{" "}
          {cloud
            ? "Private, by invitation only"
            : "Stored locally on this computer"}
        </small>
      </div>
      <div className="bar" />
      <div className="bar low" />
    </div>
  );
}
