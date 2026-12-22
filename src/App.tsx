import { Building2, FileStack } from "lucide-react";
import { Operations } from "./OperationsPage";
import { ask } from "./Ask";
import { FieldMenu } from "./FieldMenu";
import { applyTheme, savedTheme, saveTheme, themes } from "./themes";
import { defaults, stage, notice } from "./operations";
import {
  blockersOf,
  choose,
  labelsOf,
  tidy,
  withLabels,
  endpoint,
  nextId,
  removeIssue,
} from "./workspace";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type MouseEvent,
} from "react";
import {
  ChartNoAxesCombined,
  ChartGantt,
  Repeat2,
  Plug,
  Inbox,
  Search,
  SquarePen,
  ChevronDown,
  Settings2,
  Plus,
  Columns3,
  List,
  PanelLeft,
  Check,
  Star,
  Archive,
  Link2,
  Trash2,
  Users,
  Tags,
  Keyboard,
  MessageSquare,
  ArrowUpRight,
  Copy,
  Command,
  Menu,
  X,
  Hexagon,
  CheckCheck,
  Download,
  Ellipsis,
  Bookmark,
  UserRound,
  Hash,
  SquareStack,
} from "lucide-react";
import {
  type Issue,
  type Workspace,
  type Field,
  type Filters,
  type View,
  personal,
  fieldTitle,
  statuses,
  priorities,
  today,
  dateLabel,
  newIssue,
  matches,
  active,
  hasLoop,
} from "./workspace";
import {
  Emoji,
  Avatar,
  ProjectIcon,
  TeamIcon,
  Modal,
  Heading,
  Value,
  Status,
  optionsFor,
} from "./components";
import { IssueEditor, RecordEditor, type RecordKind } from "./Editors";
import { Integrations } from "./Integrations";
import { IssuePage } from "./IssuePage";
import { Profile, Security } from "./Profile";
import { signOut, Teams, useAccess } from "./Accounts";
import { Mark } from "./Mark";
import { teamUrl } from "./access";
import { Automations } from "./Automations";
import { Insights } from "./Insights";
import { ProjectOverview } from "./ProjectOverview";
import { TeamHome } from "./TeamHome";
import {
  AgentIcon,
  AutomationIcon,
  Caret,
  ComposeIcon,
  CycleIcon,
  DisplayIcon,
  DocumentIcon,
  FilterIcon,
  FocusIcon,
  HomeIcon,
  InboxIcon,
  InitiativeIcon,
  IssuesIcon,
  MoreIcon,
  PanelIcon,
  ProjectsIcon,
  ReviewsIcon,
  TriageIcon,
  ViewsIcon,
} from "./Icons";
import { Timeline } from "./Timeline";
import { History } from "./History";
import { Assistant } from "./Assistant";
import { ImportDialog } from "./ImportDialog";
import { approach, Stage, useGlide, useLeaving, useNearLight } from "./motion";
import { modKey } from "./platform";
import {
  CircleDashed,
  CircleHelp,
  CircleUserRound,
  FileUp,
  History as HistoryIcon,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import "./planning.css";
import "./tools.css";
const operations = [
  "Triage",
  "Templates",
  "Customers",
  "Preferences",
  "Workflow",
];
const planningPages = [
  ...operations,
  "Dashboard",
  "Reports",
  "Timeline",
  "Automations",
  "History",
  "Assistant",
  "Profile",
  "Security",
  "Integrations",
  "Teams",
  "Import",
  "Home",
];
// What a page is called on screen when it differs from its internal name.
const titles: Record<string, string> = {
  "My issues": "Issues",
  Dashboard: "Home",
  Assistant: "Agent",
};
const teamPages = ["Issues", "Triage", "Cycles", "Home"];
type Entry = [page: string, label: string, Icon: LucideIcon];
// Settings open in a window over the page.
const settings: [string, Entry[]][] = [
  [
    "Account",
    [
      ["Preferences", "Preferences", Settings2],
      ["Profile", "Profile", CircleUserRound],
      ["Security", "Security & access", ShieldCheck],
    ],
  ],
  [
    "Issues",
    [
      ["Labels", "Labels", Tags],
      ["Templates", "Templates", FileStack],
      ["Workflow", "Statuses & SLAs", CircleDashed],
    ],
  ],
  ["Features", [["Integrations", "Integrations", Plug]]],
  [
    "Administration",
    [
      ["Teams", "Teams & access", Users],
      ["Members", "Local members", UserRound],
      ["Import", "Import & export", FileUp],
      ["History", "History", HistoryIcon],
    ],
  ],
];
const settingsPages = settings.flatMap(([, items]) =>
  items.map(([page]) => page),
);
const moreNav: Entry[] = [
  ["Reports", "Reports", ChartNoAxesCombined],
  ["Timeline", "Timeline", ChartGantt],
  ["Customers", "Customers", Building2],
  ["Triage", "Triage", TriageIcon as LucideIcon],
];
const issueHash = /^#issue-([1-9]\d*)$/;
const listPages = [
  "Projects",
  "Initiatives",
  "Cycles",
  "Views",
  "Documents",
  "Members",
  "Labels",
  "Inbox",
];
const tabs = ["All issues", "Active", "Backlog"];
const overview = "Overview";
const tabOrder = ["Active", "Backlog", "All issues"];
const filters: Field[] = [
  "status",
  "priority",
  "assignee",
  "project",
  "label",
  "cycle",
];
const shortcutList = [
  ["Create issue", "C"],
  ["Search issues", "/"],
  ["Command menu", modKey + " K"],
  ["Filter", "F"],
  ["Toggle board", "B"],
  ["Navigate issues", "↑ ↓"],
  ["Open issue", "Enter"],
  ["Change status", "S"],
  ["Assign issue", "A"],
  ["Set priority", "P"],
  ["Show or hide sidebar", "["],
  ["Close", "Esc"],
  ["Keyboard shortcuts", "?"],
];
type MenuState = {
  name: string;
  x: number;
  // Below the control it hangs from `y`; above, it stands on `bottom`.
  y?: number;
  bottom?: number;
  room?: number;
  // Where the menu grows from, relative to its own corner.
  from?: string;
  id?: number;
  field?: Field;
};
const defaultPage = "Issues";
export function App({
  seen,
  setSeen,
  db,
  update,
}: {
  seen: Record<number, string>;
  setSeen: (next: Record<number, string>) => void;
  db: Workspace;
  update: (next: Workspace) => void;
}) {
  const { session, team, online, viewer, connected } = useAccess();
  const me = team ? session.user.name : db.people[0].name;
  function manageTeams() {
    go("Teams");
  }
  // The assistant runs on the person's own Mac, so a server has no such page.
  const pages = planningPages.filter(
    (p) => !session.cloud || p !== "Assistant",
  );
  const [page, setPage] = useState(
    () =>
      pages.find(
        (p) =>
          !settingsPages.includes(p) && location.hash === "#" + p.toLowerCase(),
      ) ?? defaultPage,
  );
  const [setting, setSetting] = useState(
    () =>
      settingsPages.find((p) => location.hash === "#" + p.toLowerCase()) ?? "",
  );
  const [find, setFind] = useState("");
  // Projects and Views appear under both the workspace and the team.
  const [via, setVia] = useState("");
  const [openId, setOpenId] = useState(() =>
    Number(location.hash.match(issueHash)?.[1] ?? 0),
  );
  const [tab, setTab] = useState(tabs[0]);
  const [filter, setFilter] = useState<Filters>({});
  const [board, setBoard] = useState(localStorage.nearLayout === "board");
  const [order, setOrder] = useState("Manual");
  const [group, setGroup] = useState<Field>("status");
  const [hidden, setHidden] = useState<string[]>([]);
  const [collapse, setCollapse] = useState<string[]>([]);
  const [side, setSide] = useState(window.innerWidth > 800);
  const [summary, setSummary] = useState(false);
  const [theme, setTheme] = useState(() => savedTheme(session.user.id));
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [modal, setModal] = useState("");
  const [record, setRecord] = useState("");
  const [draft, setDraft] = useState<Issue | null>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [focus, setFocus] = useState(0);
  const [drag, setDrag] = useState(0);
  const [target, setTarget] = useState("");
  const [toast, setToast] = useState("");
  const [viewName, setViewName] = useState("");
  const [custom, setCustom] = useState("");
  const [show, setShow] = useState(["label", "project", "assignee", "created"]);
  const timer = useRef(0);
  useNearLight();
  const [shownMenu, menuLeaving] = useLeaving(menu);
  const [shownSetting, settingLeaving] = useLeaving(setting, 130);
  const [shownToast, toastLeaving] = useLeaving(toast, 150);
  const [sideShown, sideLeaving] = useLeaving(side, 200);
  // The sidebar only slides in after it has been closed once.
  const sideClosed = useRef(!side);
  if (!side) sideClosed.current = true;
  const mainRef = useRef<HTMLElement>(null);
  const navRef = useGlide<HTMLDivElement>(".nav.selected");
  const tabsRef = useGlide<HTMLDivElement>(".active");
  const settingsNavRef = useGlide<HTMLElement>(".nav.selected");
  const resultsRef = useGlide<HTMLDivElement>(".selected", 110);
  const all = db.issues.filter((i) => !i.archived);
  const opened = db.issues.find((i) => i.id === openId);
  const planning = planningPages.includes(page);
  const isList = planning || listPages.includes(page);
  const isProject = db.projects.some((p) => page === "project:" + p.name);
  const isCycle = page.startsWith("cycle:");
  const name = page.includes(":") ? page.slice(page.indexOf(":") + 1) : page;
  const heading = custom || (page === "Home" ? "Home" : (titles[page] ?? name));
  const inTeam =
    teamPages.includes(page) ||
    page.startsWith("cycle:") ||
    (["Projects", "Views"].includes(page) && via === "team-" + page);
  const teamName = team?.name ?? db.teamName ?? "Product";
  const listing = db.issues.filter(
    (i) =>
      (page === "Archive" ? i.archived : !i.archived && !i.triage) &&
      (page !== "My issues" || i.assignee === me) &&
      (page !== "Reviews" ||
        !!i.github?.links.some((l) => l.path.startsWith("pull/"))) &&
      (!isProject || i.project === name) &&
      (!isCycle || i.cycle === name) &&
      ([tabs[0], overview].includes(tab) ||
        (tab === "Active" ? active(i) : i.status === "Backlog")) &&
      matches(i, filter, all),
  );
  const groups =
    group === "status"
      ? (db.policy?.order ?? (board ? defaults.order : statuses))
      : [...optionsFor(db, group), ""];
  const grouped = groups
    .map((g) => {
      const rows = listing.filter((i) => i[group] === g);
      if (order === "Priority")
        rows.sort(
          (a, b) =>
            (priorities.indexOf(a.priority) || 5) -
            (priorities.indexOf(b.priority) || 5),
        );
      if (order === "Title")
        rows.sort((a, b) => a.title.localeCompare(b.title));
      if (order === "Due date")
        rows.sort((a, b) => (a.due || "z").localeCompare(b.due || "z"));
      if (order === "Newest")
        rows.sort((a, b) => b.created.localeCompare(a.created));
      return { g, rows };
    })
    .filter(
      ({ g, rows }) =>
        rows.length ||
        (board &&
          group === "status" &&
          g !== "Canceled" &&
          (!filter.status || filter.status === g) &&
          (tab === tabs[0] ||
            (tab === "Active"
              ? ["In Progress", "In Review", "Todo"].includes(g)
              : g === "Backlog"))),
    );
  const flat = grouped.flatMap(({ g, rows }) =>
    hidden.includes(g) ? [] : rows,
  );
  const notifications = all
    .flatMap((i) => {
      const event = notice(i, db, me, !!team);
      return event
        ? [{ ...event, issue: i, unread: seen[i.id] !== event.key }]
        : [];
    })
    .sort((a, b) => Number(b.unread) - Number(a.unread));
  const unread = notifications.filter((n) => n.unread);
  async function markRead(id?: number) {
    const keys: Record<number, string> = {};
    for (const n of unread)
      if (!id || id === n.issue.id) keys[n.issue.id] = n.key;
    if (!Object.keys(keys).length) return;
    setSeen({ ...seen, ...keys });
    try {
      const r = await fetch(endpoint.replace("workspace", "inbox"), {
        method: "POST",
        headers: {
          "X-Near-User": String(session.user.id),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(keys),
      });
      if (!r.ok) throw new Error();
    } catch {
      setSeen(seen);
      notify("Could not mark notifications as read");
    }
  }
  function notify(s: string) {
    setToast(s);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(""), 2400);
  }
  function toggle(arr: string[], v: string) {
    return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  }
  const address = (p: string) =>
    location.pathname +
    location.search +
    (planningPages.includes(p) || settingsPages.includes(p)
      ? "#" + p.toLowerCase()
      : "");
  function go(next: string, v?: View, from = "") {
    history.replaceState(null, "", address(next));
    if (settingsPages.includes(next)) {
      setSetting(next);
      setMenu(null);
      setModal("");
      return;
    }
    setSetting("");
    setVia(from);
    setOpenId(0);
    setPage(next);
    setTab(v?.tab || tabs[0]);
    setFilter(v?.filters || {});
    setCustom(v?.name || "");
    setMenu(null);
    setModal("");
    setFocus(0);
    setHidden([]);
    setGroup(v?.group || "status");
    setOrder(v?.order || "Manual");
    setSummary(false);
    if (v) setBoard(v.board);
    if (window.innerWidth <= 800) setSide(false);
    document.querySelector(".scroll")?.scrollTo(0, 0);
  }
  // On a narrow screen the open tab can be beyond the edge of the bar.
  useLayoutEffect(() => {
    tabsRef.current
      ?.querySelector(".active")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [page, tab, custom]);
  const settingsRef = useRef<HTMLElement>(null);
  useEffect(() => settingsRef.current?.focus(), [!!setting]);
  const lastSetting = useRef(setting);
  useLayoutEffect(() => {
    if (setting && lastSetting.current)
      approach(document.querySelector(".settings-body > .scroll"), 180);
    lastSetting.current = setting;
  }, [setting]);
  const current = useRef(page);
  current.current = page;
  useEffect(() => {
    function navigate() {
      const id = Number(location.hash.match(issueHash)?.[1] ?? 0);
      setOpenId(id);
      setSetting("");
      if (id) {
        setModal("");
        setDraft(null);
        return;
      }
      const target = [...pages, ...settingsPages].find(
        (p) => location.hash === "#" + p.toLowerCase(),
      );
      // Back from an issue returns to the page still mounted behind it.
      if (target && target !== current.current) go(target);
      else if (!target && planningPages.includes(current.current))
        go(defaultPage);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  function layout(b: boolean) {
    setBoard(b);
    localStorage.nearLayout = b ? "board" : "list";
    setMenu(null);
    setHidden([]);
  }
  function importIssues() {
    setMenu(null);
    setModal("Import CSV");
  }
  function closeIssue() {
    setOpenId(0);
    history.replaceState(null, "", address(page));
  }
  function openRecord(kind: RecordKind, n = "") {
    if (kind === "Members" && team) {
      manageTeams();
      return;
    }
    if (viewer && !n) return;
    setRecord(n);
    setModal(kind);
    setMenu(null);
    if (window.innerWidth <= 800) setSide(false);
  }
  function popup(e: MouseEvent, name: string, id?: number, field?: Field) {
    e.stopPropagation();
    const box = e.currentTarget.getBoundingClientRect();
    // The right button opens the menu at the pointer.
    const r =
      e.type === "contextmenu" && e.clientX
        ? new DOMRect(e.clientX, e.clientY, 0, 0)
        : box;
    const x = Math.max(8, Math.min(r.left, innerWidth - 266));
    const below = innerHeight - r.bottom - 13,
      above = r.top - 13;
    const up = below < 340 && above > below;
    setMenu({
      name,
      id,
      field,
      x,
      ...(up ? { bottom: innerHeight - r.top + 5 } : { y: r.bottom + 5 }),
      room: Math.min(420, up ? above : below),
      from: `${r.left + Math.min(r.width, 236) / 2 - x}px ${up ? "100%" : "0"}`,
    });
  }
  function edit(i: Issue) {
    setMenu(null);
    setModal("");
    if (setting) leaveSettings();
    setFocus(i.id);
    if (db.issues.some((j) => j.id === i.id)) {
      const target = location.pathname + location.search + "#issue-" + i.id;
      if (openId) history.replaceState(null, "", target);
      else history.pushState(null, "", target);
      setDraft(null);
      setOpenId(i.id);
    } else setDraft(i);
    if (window.innerWidth <= 800) setSide(false);
    if (page === "Inbox") markRead(i.id);
  }
  function create(values: Partial<Issue> = {}) {
    if (viewer) return;
    const i = newIssue(nextId(db));
    i.status = db.policy?.initial ?? i.status;
    if (tab === "Backlog") i.status = "Backlog";
    if (isProject) i.project = name;
    if (isCycle) i.cycle = name;
    if (page === "My issues") i.assignee = me;
    for (const f of filters) if (filter[f] !== undefined) i[f] = filter[f]!;
    edit({ ...i, ...values });
  }
  function save(next: Issue, before?: number) {
    if (viewer) return false;
    const i = tidy(db, next);
    if (!i.archived && db.issues.find((o) => o.id === i.id)?.archived)
      notify("NEA-" + i.id + " restored");
    const old = db.issues.find((o) => o.id === i.id);
    if (hasLoop(db.issues, i)) {
      notify("This dependency would create a cycle");
      return false;
    }
    const changed = old
      ? ([...filters, "due"] as Field[])
          .filter((k) => k !== "label" && old[k] !== i[k])
          .map((k) => fieldTitle[k] + " → " + (i[k] || "None"))
      : [];
    if (old && labelsOf(old).join() !== labelsOf(i).join())
      changed.push("Label → " + (labelsOf(i).join(", ") || "None"));
    if (old && old.milestone !== i.milestone)
      changed.push("Milestone → " + (i.milestone || "None"));
    if (old?.archived !== i.archived && old)
      changed.push(i.archived ? "Archived" : "Restored");
    const item = changed.length
      ? {
          ...i,
          activity: [
            ...i.activity,
            { text: changed.join(" · "), date: today() },
          ],
        }
      : i;
    if (team) {
      item.creator = old?.creator || session.user.name;
      item.activity = item.activity.map((a, idx) =>
        idx < (old?.activity.length ?? 0)
          ? a
          : { ...a, author: session.user.name },
      );
    }
    let issues = old
      ? db.issues.map((j) => (j.id === i.id ? item : j))
      : [item, ...db.issues];
    if (before && before !== i.id) {
      issues = issues.filter((j) => j.id !== i.id);
      issues.splice(
        issues.findIndex((j) => j.id === before),
        0,
        item,
      );
    }
    update({ ...db, issues });
    setMenu(null);
    if (item.triage && !old?.triage) go("Triage");
    else if (!old) {
      notify("Created NEA-" + i.id);
      if (
        (isList && !planning) ||
        page === "Archive" ||
        (tab === "Active" && !active(item)) ||
        (tab === "Backlog" && item.status !== "Backlog") ||
        !matches(item, filter, all)
      )
        go("Issues");
    }
    return true;
  }
  async function discard(i: Issue) {
    const requests = db.requests?.filter((r) => r.issue === i.id).length ?? 0;
    const below = db.issues.filter((j) => j.parent === String(i.id)).length;
    const yes = await ask({
      title: "Delete NEA-" + i.id + "?",
      text:
        "“" +
        i.title +
        "” will be deleted for everyone, with its comments and files" +
        (requests ? " and linked customer requests" : "") +
        ". This cannot be undone." +
        (below ? " Its sub-issues will stay." : ""),
      action: "Delete issue",
      danger: true,
    });
    if (!yes) return;
    sessionStorage.removeItem("comment-" + endpoint + "-" + i.id);
    if (openId === i.id) closeIssue();
    update(removeIssue(db, i.id));
    notify("NEA-" + i.id + " deleted");
  }
  function search(cmd = false) {
    setQuery("");
    setIndex(0);
    setMenu(null);
    setModal(cmd ? "Commands" : "Search");
  }
  const commands: [string, () => void][] = [
    ["Create issue", () => create()],
    ["Create project", () => openRecord("Projects")],
    ["Teams & access", manageTeams],
    ["Settings", () => go("Preferences")],
    ...(viewer
      ? []
      : ([["Import from Linear", importIssues]] as [string, () => void][])),
    ["Keyboard shortcuts", () => setModal("Shortcuts")],
    ...["Issues", "My issues", ...listPages, ...pages, "Archive"].map(
      (p): [string, () => void] => [
        "Go to " +
          (settings.flatMap(([, v]) => v).find(([v]) => v === p)?.[1] ?? p),
        () => (p === "Members" && team ? manageTeams() : go(p)),
      ],
    ),
    ...themes.map((t): [string, () => void] => [
      "Change theme to " + t.name,
      () => {
        setModal("");
        chooseTheme(t.id);
      },
    ]),
  ];
  function chooseTheme(next: string, from?: Element) {
    setTheme(next);
    const paint = () => {
      saveTheme(session.user.id, next);
      applyTheme(session.user.id);
    };
    if (
      !from ||
      !document.startViewTransition ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return paint();
    const box = from.getBoundingClientRect();
    const x = box.left + box.width / 2,
      y = box.top + box.height / 2;
    const reach = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y),
    );
    document
      .startViewTransition(paint)
      .ready.then(() =>
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0 at ${x}px ${y}px)`,
              `circle(${reach}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 620,
            easing: "cubic-bezier(0.65, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        ),
      )
      // Choosing again skips the running transition; the theme still applies.
      .catch(() => {});
  }
  const q = query.toLowerCase().trim();
  const results: { text: string; icon: ReactNode; run: () => void }[] = [
    ...(modal === "Commands"
      ? commands
          .filter(([n]) => n.toLowerCase().includes(q))
          .map(([text, run]) => ({ text, run, icon: <Command /> }))
      : []),
    ...all
      .filter((i) =>
        (
          "NEA-" +
          i.id +
          " " +
          i.title +
          " " +
          i.description +
          " " +
          i.project +
          " " +
          labelsOf(i).join(" ") +
          " " +
          i.assignee
        )
          .toLowerCase()
          .includes(q),
      )
      .map((i) => ({
        text: i.title,
        icon: (
          <>
            <Status value={i.status} />
            <span className="muted">NEA-{i.id}</span>
          </>
        ),
        run: () => edit(i),
      })),
    ...db.projects
      .filter((p) => p.name.toLowerCase().includes(q))
      .map((p) => ({
        text: p.name,
        icon: <ProjectIcon db={db} name={p.name} />,
        run: () => go("project:" + p.name),
      })),
  ];
  useEffect(() => {
    const media = matchMedia("(max-width:800px)");
    const change = () => setSide(!media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    applyTheme(session.user.id);
    document.title =
      (opened ? "NEA-" + opened.id + " " + opened.title : heading) + " · NEAR";
  }, [theme, heading, opened?.title, openId]);
  // Before the first paint, so a shortcut works as soon as the page is visible.
  useLayoutEffect(() => {
    function key(e: KeyboardEvent) {
      if (!modal && !draft && document.querySelector("dialog[open]")) return;
      if (e.key === "Escape" && menu) {
        setMenu(null);
        return;
      }
      if (
        menu &&
        ["ArrowDown", "ArrowUp"].includes(e.key) &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        const items = [
          ...document.querySelectorAll<HTMLElement>(
            ".menu > button, .menu > a",
          ),
        ];
        const at = items.findIndex((i) => i === document.activeElement);
        const from =
          at < 0 ? items.findIndex((i) => i.querySelector(".check")) : at;
        const by = e.key === "ArrowDown" ? 1 : -1;
        const next = from < 0 && by < 0 ? -1 : from + by;
        items.at(next % items.length)?.focus();
        return;
      }
      if (
        menu ||
        draft ||
        modal ||
        // Radios and checkboxes keep focus after a click but take no text.
        (e.target instanceof HTMLInputElement &&
          !["radio", "checkbox"].includes(e.target.type)) ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        search(true);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (setting) {
        if (k === "escape") leaveSettings();
        return;
      }
      if (opened) {
        if (k === "escape") closeIssue();
        if (k === "j") stepIssue(1);
        if (k === "k") stepIssue(-1);
      }
      if (k === "c") {
        e.preventDefault();
        create();
      }
      if (k === "/") {
        e.preventDefault();
        search();
      }
      if (k === "?") setModal("Shortcuts");
      if (k === "[") setSide(!side);
      if (isList || opened) return;
      if (k === "b") layout(!board);
      if (k === "f")
        setMenu({
          name: "Filter",
          x: innerWidth - 290,
          y: 94,
        });
      const row = flat.find((i) => i.id === focus);
      if (k === "arrowdown" || k === "arrowup") {
        if (document.activeElement instanceof HTMLButtonElement)
          document.activeElement.blur();
        e.preventDefault();
        const id =
          flat[
            Math.min(
              flat.length - 1,
              Math.max(
                0,
                flat.findIndex((i) => i.id === focus) +
                  (k === "arrowdown" ? 1 : -1),
              ),
            )
          ]?.id;
        if (id) {
          setFocus(id);
          document
            .getElementById("issue-" + id)
            ?.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }
      if (row && k === "enter" && !(e.target instanceof HTMLButtonElement))
        edit(row);
      if (!viewer && row && ["s", "p", "a"].includes(k))
        setMenu({
          name: "Edit",
          id: row.id,
          field: k === "s" ? "status" : k === "p" ? "priority" : "assignee",
          x: innerWidth / 2 - 120,
          y: Math.max(8, innerHeight / 2 - 180),
        });
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const spot = flat.findIndex((i) => i.id === openId);
  function stepIssue(by: number) {
    const next = !isList && spot >= 0 ? flat[spot + by] : undefined;
    if (next) edit(next);
  }
  function leaveSettings() {
    setSetting("");
    setFind("");
    history.replaceState(
      null,
      "",
      openId
        ? location.pathname + location.search + "#issue-" + openId
        : address(page),
    );
  }
  function nav(
    n: string,
    icon: ReactNode,
    {
      count = 0,
      id = n,
      label,
      key = id,
    }: { count?: number; id?: string; label?: string; key?: string } = {},
  ) {
    const here = key === id ? !via.startsWith("team-") : via === key;
    return (
      <button
        key={key}
        aria-label={label && count ? label + " " + count : label}
        aria-current={id === page && !custom && here ? "page" : undefined}
        className={"nav " + (id === page && !custom && here ? "selected" : "")}
        onClick={() => go(id, undefined, key === id ? "" : key)}
      >
        {icon}
        <span className="trim">{n}</span>
        {!!count && <span className="count">{count}</span>}
      </button>
    );
  }
  function section(title: string, children: ReactNode, team = false) {
    const closed = collapse.includes(title);
    return (
      <section>
        <button
          className={team ? "nav team" : "section-title"}
          aria-expanded={!closed}
          onClick={() => setCollapse(toggle(collapse, title))}
        >
          {team && teamIcon}
          <span className="trim">{title}</span>
          <Caret closed={closed} />
        </button>
        <div
          className={"section-fold" + (closed ? " closed" : "")}
          inert={closed}
        >
          <div>{children}</div>
        </div>
      </section>
    );
  }
  const teamIcon = <TeamIcon icon={db.teamIcon} />;
  const waiting = all.filter((i) => i.triage).length;
  const cycles = db.cycles
    .filter((c) => c.end >= today())
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 2);
  const sidebar = (
    <aside
      className={
        sideLeaving ? "leaving" : sideClosed.current ? "entering" : undefined
      }
      inert={!!setting || sideLeaving}
      aria-hidden={!!setting || sideLeaving || undefined}
    >
      <div className="brand">
        <button onClick={(e) => popup(e, "Workspace")}>
          <Mark size={18} />
          <span>NEAR{personal && <small>Personal</small>}</span>
          <ChevronDown size={12} />
        </button>
        <span className="grow" />
        <button
          className="round"
          title="Search (/)"
          aria-label="Search"
          onClick={() => search()}
        >
          <Search size={14} />
        </button>
        <button
          className="round compose"
          title="Create issue (C)"
          aria-label="Create issue"
          onClick={() => create()}
        >
          <ComposeIcon />
        </button>
      </div>
      <div className="sidebar-content" ref={navRef}>
        {nav("Inbox", <InboxIcon />, { count: unread.length })}
        {nav("Reviews", <ReviewsIcon />)}
        {nav("Issues", <FocusIcon />, { id: "My issues", label: "My issues" })}
        {nav("Documents", <DocumentIcon />)}
        {!session.cloud && nav("Agent", <AgentIcon />, { id: "Assistant" })}
        {section(
          "Workspace",
          <>
            {nav("Home", <HomeIcon />, { id: "Dashboard" })}
            {nav("Initiatives", <InitiativeIcon />)}
            {nav("Projects", <ProjectsIcon />)}
            {nav("Views", <ViewsIcon />)}
            {nav("Automations", <AutomationIcon />)}
            {moreNav
              .filter(([p]) => p === page && p !== "Triage")
              .map(([p, label, Icon]) =>
                nav(label, <Icon size={14} />, { id: p }),
              )}
            <button className="nav more" onClick={(e) => popup(e, "More")}>
              <MoreIcon />
              More
            </button>
          </>,
        )}
        {!!db.favorites.length &&
          section(
            "Favorites",
            db.favorites.map((n) =>
              nav(n, <ProjectIcon db={db} name={n} />, { id: "project:" + n }),
            ),
          )}
        {section(
          "Your teams",
          <>
            {section(
              teamName,
              <div className="indent">
                {nav("Home", <HomeIcon />, { id: "Home", label: "Team home" })}
                {(waiting > 0 || page === "Triage") &&
                  nav("Triage", <TriageIcon />, { count: waiting })}
                {nav("Issues", <IssuesIcon />)}
                {nav("Cycles", <CycleIcon />)}
                {!!cycles.length && (
                  <div className="cycle-links">
                    {cycles.map((c) =>
                      nav(c.start <= today() ? "Current" : "Upcoming", null, {
                        id: "cycle:" + c.name,
                      }),
                    )}
                  </div>
                )}
                {nav("Projects", <ProjectsIcon />, {
                  label: "Team projects",
                  key: "team-Projects",
                })}
                {nav("Views", <ViewsIcon />, {
                  label: "Team views",
                  key: "team-Views",
                })}
              </div>,
              true,
            )}
            {session.teams
              .filter((t) => t.id !== team?.id)
              .map((t) => (
                <a className="nav team" key={t.id} href={teamUrl(t.id)}>
                  <TeamIcon icon={t.icon} />
                  <span className="trim">{t.name}</span>
                  <Caret closed />
                </a>
              ))}
          </>,
        )}
      </div>
      <div className="foot">
        <button
          aria-label="Help"
          title="Help"
          onClick={(e) => popup(e, "Help")}
        >
          <CircleHelp size={14} />
        </button>
      </div>
    </aside>
  );
  const settingsWindow = shownSetting && (
    <div
      className={"settings-shade" + (settingLeaving ? " leaving" : "")}
      inert={settingLeaving}
      onClick={leaveSettings}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="settings-window in-settings"
        tabIndex={-1}
        ref={settingsRef}
        onClick={(e) => e.stopPropagation()}
      >
        <nav
          className="settings-nav"
          aria-label="Settings"
          ref={settingsNavRef}
        >
          <label className="settings-search">
            <Search size={14} />
            <input
              aria-label="Search settings"
              placeholder="Search…"
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          </label>
          {settings.map(([title, items]) => {
            const shown = items.filter(
              ([p, label]) =>
                (p !== "Members" || !team) &&
                label.toLowerCase().includes(find.trim().toLowerCase()),
            );
            return (
              !!shown.length && (
                <div className="settings-group" key={title}>
                  <div className="section-title">{title}</div>
                  {shown.map(([p, label, Icon]) => (
                    <button
                      key={p}
                      className={
                        "nav " + (p === shownSetting ? "selected" : "")
                      }
                      aria-current={p === shownSetting ? "page" : undefined}
                      onClick={() => go(p)}
                    >
                      <Icon size={16} />
                      <span className="trim">{label}</span>
                    </button>
                  ))}
                </div>
              )
            );
          })}
        </nav>
        <div className="settings-body">
          <button
            className="settings-close"
            aria-label="Close settings"
            title="Close (Esc)"
            onClick={leaveSettings}
          >
            <X size={16} />
          </button>
          {["Labels", "Members"].includes(shownSetting) ? (
            <div className="scroll settings-page">
              <div className="settings-column">
                <div className="op-title">
                  <h2>
                    {shownSetting === "Labels" ? "Labels" : "Local members"}
                  </h2>
                  <span className="grow" />
                  <button
                    className="primary"
                    onClick={() => openRecord(shownSetting as RecordKind)}
                  >
                    <Plus />
                    New {shownSetting === "Labels" ? "label" : "member"}
                  </button>
                </div>
                <div className="card">{records(shownSetting)}</div>
              </div>
            </div>
          ) : (
            renderPage(shownSetting)
          )}
        </div>
      </section>
    </div>
  );
  // Long lists redraw only the rows that changed, so arrows and menus stay
  // quick. A kept row must reach the current edit through the reference.
  const editNow = useRef(edit);
  editNow.current = edit;
  const drawn = useRef(new Map<number, { from: unknown[]; row: ReactNode }>());
  function issueRow(i: Issue) {
    const from = [i, db, board, show, viewer, focus === i.id, drag === i.id];
    const kept = drawn.current.get(i.id);
    if (kept?.from.every((v, n) => v === from[n])) return kept.row;
    const row = renderRow(i);
    drawn.current.set(i.id, { from, row });
    return row;
  }
  function renderRow(i: Issue) {
    function field(f: Field, iconOnly = false, cls = "") {
      return (
        <button
          disabled={viewer}
          aria-label={fieldTitle[f] + " for NEA-" + i.id}
          title={f === "status" ? stage(db, i[f]) : i[f] || fieldTitle[f]}
          className={cls + " f-" + f}
          onClick={(e) => popup(e, "Edit", i.id, f)}
        >
          <Value db={db} field={f} value={i[f]} iconOnly={iconOnly} />
        </button>
      );
    }
    const extras = (
      <>
        {board &&
          i.priority !== "No priority" &&
          field("priority", true, "chip")}
        {show.includes("label") &&
          labelsOf(i).map((l) => (
            <button
              key={l}
              disabled={viewer}
              aria-label={"Label " + l + " for NEA-" + i.id}
              title={l}
              className="chip f-label"
              onClick={(e) => popup(e, "Edit", i.id, "label")}
            >
              <Value db={db} field="label" value={l} />
            </button>
          ))}
        {show.includes("project") &&
          i.project &&
          field("project", false, "chip")}
        {show.includes("cycle") && i.cycle && field("cycle", false, "chip")}
        {show.includes("due") && i.due && field("due", false, "chip")}
        {!board && show.includes("assignee") && field("assignee", true)}
        {show.includes("created") && (
          <span className="created">
            {board && "Created "}
            {dateLabel(i.created)}
          </span>
        )}
      </>
    );
    return (
      <div
        key={i.id}
        id={"issue-" + i.id}
        data-id={i.id}
        data-flip={i.id}
        className={
          "row " +
          (focus === i.id ? "focused " : "") +
          (drag === i.id ? "dragging" : "")
        }
        draggable={!viewer}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", String(i.id));
          setDrag(i.id);
        }}
        onDragEnd={() => {
          setDrag(0);
          setTarget("");
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!viewer) popup(e, "Actions", i.id);
        }}
        onClick={() => editNow.current(i)}
      >
        <div className="identity">
          {!board && field("priority", true)}
          <span className="code">NEA-{i.id}</span>
          {!board && field("status", true)}
          {board && show.includes("assignee") && field("assignee", true)}
        </div>
        <div className="title-line">
          {board && field("status", true)}
          <button
            className="issue-title"
            title={i.title}
            onFocus={() => setFocus(i.id)}
          >
            {i.title}
          </button>
        </div>
        {matches(i, { blocked: "yes" }, all) && (
          <span
            className="blocked"
            title={
              "Blocked by " +
              blockersOf(i)
                .map((b) => "NEA-" + b)
                .join(", ")
            }
          >
            ⊘
          </span>
        )}
        {i.repeat && (
          <span
            className="muted"
            title={i.repeat.frequency + " · " + i.repeat.next}
          >
            <Repeat2 size={14} />
          </span>
        )}
        {!!i.activity.filter((a) => a.comment).length && (
          <span className="comments">
            <MessageSquare size={13} />
            {i.activity.filter((a) => a.comment).length}
          </span>
        )}
        <div className="extras">{extras}</div>
      </div>
    );
  }
  function renderGroups() {
    return (
      <div className={"scroll " + (board ? "board" : "list")}>
        {grouped.map(({ g, rows }) => (
          <div
            className={"group " + (target === "g" + g ? "over" : "")}
            key={g}
            data-group={g}
            onDragOver={(e) => {
              if (drag) {
                e.preventDefault();
                setTarget("g" + g);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              const item = db.issues.find((i) => i.id === drag);
              if (item)
                save(
                  group === "label"
                    ? withLabels(item, [g, ...(item.otherLabels ?? [])])
                    : { ...item, [group]: g },
                  Number(
                    (e.target as HTMLElement).closest<HTMLElement>("[data-id]")
                      ?.dataset.id,
                  ),
                );
              setTarget("");
              setDrag(0);
            }}
          >
            <div className="group-head" data-flip={"g" + g}>
              <button
                className="group-label"
                onClick={() => setHidden(toggle(hidden, g))}
              >
                {!board && <Caret closed={hidden.includes(g)} />}
                <Value db={db} field={group} value={g} iconOnly />
                {group === "status" ? stage(db, g) : g || "None"}
                <span className="muted">{rows.length}</span>
              </button>
              <span className="grow" />
              <button
                aria-label={"Add issue to " + g}
                onClick={() => create({ [group]: g })}
              >
                <Plus />
              </button>
            </div>
            {!hidden.includes(g) && rows.map(issueRow)}
            {board && !hidden.includes(g) && (
              <button
                className="add-row"
                onClick={() => create({ [group]: g })}
              >
                <Plus />
                Add issue
              </button>
            )}
          </div>
        ))}
        {!grouped.length && (
          <div className="empty">
            {page === "Reviews" ? (
              <ReviewsIcon size={28} />
            ) : (
              <SquareStack size={28} />
            )}
            <strong>
              {page === "Reviews"
                ? "No issues with pull requests"
                : "No issues here"}
            </strong>
            <button
              onClick={() =>
                Object.keys(filter).length ? setFilter({}) : create()
              }
            >
              {Object.keys(filter).length ? "Clear filters" : "Create issue"}
            </button>
          </div>
        )}
      </div>
    );
  }
  function records(page: string) {
    if (page === "Inbox")
      return (
        <div className="scroll">
          {notifications.map(({ issue: i, label, unread }) => (
            <button
              className={"record " + (openId === i.id ? "selected" : "")}
              key={i.id}
              onClick={() => edit(i)}
            >
              <Status value={i.status} />
              <div>
                <strong>{i.title}</strong>
                <small>{label}</small>
              </div>
              <span className="grow" />
              {unread && (
                <i className="dot" style={{ background: "#8999ff" }} />
              )}
              <small className="record-id">NEA-{i.id}</small>
            </button>
          ))}
          {!notifications.length && <div className="empty">Inbox is empty</div>}
        </div>
      );
    if (page === "Projects")
      return (
        <div className="scroll project-table" role="table">
          <div className="project-row project-head" role="row">
            {["Name", "Initiative", "Target date", "Issues", "Progress"].map(
              (h) => (
                <span role="columnheader" key={h}>
                  {h}
                </span>
              ),
            )}
            <span />
          </div>
          {db.projects.map((p) => {
            const rows = all.filter((i) => i.project === p.name && !i.triage);
            const done = rows.filter((i) => i.status === "Done").length;
            const part = rows.length
              ? Math.round((done / rows.length) * 100)
              : 0;
            return (
              <div className="project-row" role="row" key={p.name}>
                <button
                  className="project-name"
                  onClick={() => go("project:" + p.name)}
                >
                  <ProjectIcon db={db} name={p.name} />
                  <strong className="trim">{p.name}</strong>
                  <small className="trim">{p.description}</small>
                </button>
                <span className="trim">{p.initiative || "—"}</span>
                <span>{dateLabel(p.targetDate ?? "") || "—"}</span>
                <span>{rows.length}</span>
                <span className="part">
                  <svg viewBox="0 0 14 14" width="14" height="14" fill="none">
                    <circle
                      cx="7"
                      cy="7"
                      r="5.5"
                      stroke="var(--outline)"
                      strokeWidth="2"
                    />
                    <circle
                      cx="7"
                      cy="7"
                      r="5.5"
                      stroke="var(--accent)"
                      strokeWidth="2"
                      pathLength="100"
                      strokeDasharray={part + " 100"}
                      transform="rotate(-90 7 7)"
                    />
                  </svg>
                  {part}%
                </span>
                <span className="project-tools">
                  <button
                    title="Favorite"
                    aria-label={"Favorite " + p.name}
                    onClick={() =>
                      update({
                        ...db,
                        favorites: toggle(db.favorites, p.name),
                      })
                    }
                  >
                    <Star
                      fill={db.favorites.includes(p.name) ? "#efb550" : "none"}
                      color={
                        db.favorites.includes(p.name) ? "#efb550" : undefined
                      }
                    />
                  </button>
                  <button
                    title="Edit"
                    aria-label={"Edit " + p.name}
                    onClick={() => openRecord("Projects", p.name)}
                  >
                    <SquarePen />
                  </button>
                </span>
              </div>
            );
          })}
          {!db.projects.length && <div className="empty">No projects yet</div>}
        </div>
      );
    const items = {
      Initiatives: db.initiatives,
      Cycles: db.cycles,
      Views: db.views,
      Documents: db.documents,
      Members: db.people,
      Labels: db.labels,
    }[page]!;
    return (
      <div className="scroll records">
        {items.map(({ name: n }, idx) => {
          const related = all.filter((i) =>
            i.triage
              ? false
              : page === "Cycles"
                ? i.cycle === n
                : page === "Initiatives"
                  ? db.projects.some(
                      (p) => p.initiative === n && p.name === i.project,
                    )
                  : page === "Members"
                    ? i.assignee === n
                    : labelsOf(i).includes(n),
          );
          const progress = related.length
            ? Math.round(
                (related.filter((i) => i.status === "Done").length /
                  related.length) *
                  100,
              )
            : 0;
          const detail =
            page === "Initiatives"
              ? db.initiatives[idx].description +
                (db.initiatives[idx].targetDate
                  ? " · " + dateLabel(db.initiatives[idx].targetDate)
                  : "")
              : page === "Cycles"
                ? dateLabel(db.cycles[idx].start) +
                  " – " +
                  dateLabel(db.cycles[idx].end)
                : page === "Documents"
                  ? db.documents[idx].project
                  : page === "Views"
                    ? db.views[idx].description ||
                      Object.entries(db.views[idx].filters)
                        .map(
                          ([f, v]) =>
                            f + " · " + (f === "status" ? stage(db, v) : v),
                        )
                        .join(", ")
                    : related.length + " issues";
          const open = () => {
            if (page === "Cycles") go("cycle:" + n);
            else if (page === "Views") go(db.views[idx].scope, db.views[idx]);
            else if (page === "Members" || page === "Labels") {
              go("Issues");
              setFilter({ [page === "Members" ? "assignee" : "label"]: n });
            } else openRecord(page as RecordKind, n);
          };
          return (
            <div className="record" key={n}>
              <button className="record-main" onClick={open}>
                {page === "Cycles" ? (
                  <CycleIcon size={16} />
                ) : page === "Members" ? (
                  <Avatar db={db} name={n} />
                ) : page === "Labels" ? (
                  <Value db={db} field="label" value={n} iconOnly />
                ) : page === "Views" ? (
                  <ViewsIcon size={16} />
                ) : page === "Documents" && db.documents[idx].icon ? (
                  <Emoji value={db.documents[idx].icon!} />
                ) : page === "Documents" ? (
                  <DocumentIcon size={16} />
                ) : (
                  <InitiativeIcon size={16} />
                )}
                <div>
                  <strong>{n}</strong>
                  <small>{detail}</small>
                </div>
              </button>
              {["Initiatives", "Cycles"].includes(page) && (
                <>
                  <span className="progress">
                    {related.length} issues{" "}
                    <progress max="100" value={progress} />
                    {progress}%
                  </span>
                </>
              )}
              {page === "Views" ? (
                <button
                  aria-label="Remove view"
                  onClick={async () => {
                    if (
                      await ask({
                        title: "Remove “" + n + "”?",
                        text: "The issues in this view will stay.",
                        action: "Remove view",
                        danger: true,
                      })
                    )
                      update({
                        ...db,
                        views: db.views.filter((v) => v.name !== n),
                      });
                  }}
                >
                  <X />
                </button>
              ) : (
                <button
                  title="Edit"
                  onClick={() => openRecord(page as RecordKind, n)}
                >
                  <SquarePen />
                </button>
              )}
            </div>
          );
        })}
        {!items.length && (
          <div className="empty">No {page.toLowerCase()} yet</div>
        )}
      </div>
    );
  }
  function popover(m: MenuState) {
    const issue = db.issues.find((i) => i.id === m.id);
    const choice = (
      n: string,
      ic: ReactNode,
      run: () => void,
      checked = false,
    ) => (
      <button
        key={n}
        onClick={() => {
          setMenu(null);
          run();
        }}
      >
        {ic}
        <span className="trim">{n}</span>
        {checked && <Check className="check" />}
      </button>
    );
    const sub = (field: Field) => setMenu({ ...m, name: "Choose", field });
    function addFilter(k: string, v: string) {
      setFilter({ ...filter, [k]: v });
      setMenu(null);
    }
    let content: ReactNode;
    if (m.name === "Workspace")
      content = (
        <>
          {choice("Preferences…", null, () => go("Preferences"))}
          <hr />
          {choice("Workspace settings", null, () => go("Workflow"))}
          {choice("Invite and manage members", null, manageTeams)}
          <hr />
          <button onClick={() => setMenu({ ...m, name: "Switch workspace" })}>
            <span className="trim">Switch workspace</span>
            <span className="grow" />
            <Caret closed />
          </button>
          {choice("Log out", null, async () => {
            if (!(await signOut())) notify("Could not sign out. Try again.");
          })}
        </>
      );
    else if (m.name === "Switch workspace")
      content = (
        <>
          <a href="/?space=personal">
            <UserRound />
            Personal workspace{personal && <Check className="check" />}
          </a>
          {session.teams.map((t) => (
            <a key={t.id} href={teamUrl(t.id)}>
              <TeamIcon icon={team?.id === t.id ? db.teamIcon : t.icon} />
              <span className="trim">{t.name}</span>
              {team?.id === t.id && <Check className="check" />}
            </a>
          ))}
        </>
      );
    else if (m.name === "More")
      content = (
        <>
          {moreNav.map(([p, label, Icon]) =>
            choice(label, <Icon size={16} />, () => go(p)),
          )}
          {choice("Archive", <Archive />, () => go("Archive"))}
        </>
      );
    else if (m.name === "Help")
      content = (
        <>
          {choice("Keyboard shortcuts", <Keyboard />, () =>
            setModal("Shortcuts"),
          )}
          {choice("Command menu", <Command />, () => search(true))}
          {choice("Hide sidebar", <PanelLeft />, () => setSide(false))}
        </>
      );
    else if (m.name === "Filter")
      content = (
        <>
          {filters.map((f, idx) =>
            choice(
              fieldTitle[f],
              [
                <Status value="Todo" />,
                <Settings2 />,
                <UserRound />,
                <ProjectsIcon size={16} />,
                <Tags />,
                <CycleIcon size={16} />,
              ][idx],
              () => sub(f),
            ),
          )}
          <hr />
          {choice("Blocked", <Hexagon />, () => addFilter("blocked", "yes"))}
          {choice("Overdue", <Hash />, () => addFilter("overdue", "yes"))}
          {choice("Due soon or in progress", <Hash />, () =>
            addFilter("soon", "yes"),
          )}
        </>
      );
    else if (m.name === "Display")
      content = (
        <>
          <div className="seg">
            <button
              aria-label="List layout"
              className={!board ? "active" : ""}
              onClick={() => layout(false)}
            >
              <List size={16} />
              List
            </button>
            <button
              aria-label="Board layout"
              className={board ? "active" : ""}
              onClick={() => layout(true)}
            >
              <Columns3 size={16} />
              Board
            </button>
          </div>
          <label>
            Grouping
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value as Field);
                setHidden([]);
              }}
            >
              {filters.map((f) => (
                <option key={f} value={f}>
                  {fieldTitle[f]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ordering
            <select value={order} onChange={(e) => setOrder(e.target.value)}>
              {["Manual", "Priority", "Title", "Newest", "Due date"].map(
                (o) => (
                  <option key={o}>{o}</option>
                ),
              )}
            </select>
          </label>
          <hr />
          <small>Display properties</small>
          <div className="toggles">
            {["assignee", "project", "label", "cycle", "due", "created"].map(
              (n) => (
                <button
                  key={n}
                  className={show.includes(n) ? "on" : ""}
                  onClick={() => setShow(toggle(show, n))}
                >
                  {n === "created" ? "Created" : fieldTitle[n as Field]}
                </button>
              ),
            )}
          </div>
        </>
      );
    else if (m.name === "Actions" && issue)
      content = (
        <>
          {openId !== issue.id &&
            choice("Open issue", <ArrowUpRight />, () => edit(issue))}
          {(["status", "priority", "assignee", "label", "due"] as Field[]).map(
            (f) => (
              <button key={f} onClick={() => sub(f)}>
                <Value db={db} field={f} value={issue[f]} iconOnly />
                <span className="trim">{fieldTitle[f]}</span>
                <span className="grow" />
                <Caret closed />
              </button>
            ),
          )}
          <hr />
          {choice("Create sub-issue", <Plus />, () =>
            create({ parent: String(issue.id), project: issue.project }),
          )}
          {choice("Duplicate", <Copy />, () =>
            create({
              ...issue,
              id: nextId(db),
              created: today(),
              archived: false,
              title: issue.title + " (copy)",
              github: undefined,
              repeat: undefined,
              source: undefined,
              external: undefined,
              duplicateOf: undefined,
              completedOn: undefined,
              sla: undefined,
              activity: [],
            }),
          )}
          {choice("Copy link", <Link2 />, async () => {
            try {
              await navigator.clipboard.writeText(
                location.origin +
                  location.pathname +
                  location.search +
                  "#issue-" +
                  issue.id,
              );
              notify("Link copied");
            } catch {
              notify("Could not copy the link");
            }
          })}
          <hr />
          {choice(issue.archived ? "Restore" : "Archive", <Archive />, () =>
            save({ ...issue, archived: !issue.archived }),
          )}
          <button
            className="danger"
            onClick={() => {
              setMenu(null);
              void discard(issue);
            }}
          >
            <Trash2 />
            <span className="trim">Delete…</span>
          </button>
        </>
      );
    else if (m.field) {
      const f = m.field;
      content = (
        <FieldMenu
          db={db}
          field={f}
          me={me}
          due={issue?.due}
          title={issue ? undefined : "Filter by " + fieldTitle[f] + "…"}
          chosen={(v) =>
            issue
              ? f === "label" && v
                ? labelsOf(issue).includes(v)
                : issue[f] === v
              : filter[f] === v
          }
          pick={(v) => {
            if (!issue) return addFilter(f, v);
            // Several labels can be ticked in one visit.
            if (save(choose(issue, f, v)) && f === "label" && v) setMenu(m);
          }}
        />
      );
    } else
      content = (
        <>
          {!viewer &&
            choice("Save view", <Bookmark />, () => {
              setViewName("");
              setModal("Save view");
            })}
          {choice("Keyboard shortcuts", <Keyboard />, () =>
            setModal("Shortcuts"),
          )}
          {choice("Command menu", <Command />, () => search(true))}
        </>
      );
    return (
      <div
        className={"shield" + (menuLeaving ? " leaving" : "")}
        inert={menuLeaving}
        onClick={() => setMenu(null)}
      >
        <div
          // A second level slides in where the first one was.
          key={m.name + m.field}
          className={
            "menu" +
            (["Choose", "Switch workspace"].includes(m.name) ? " step" : "")
          }
          style={{
            left: m.x,
            top: m.y,
            bottom: m.bottom,
            maxHeight: m.room,
            transformOrigin: m.from,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {!["Workspace", "More", "Help", "Display", "Actions"].includes(
            m.name,
          ) &&
            (!m.field || m.field === "due") && (
              <small>{m.field ? fieldTitle[m.field] : m.name}</small>
            )}
          {content}
        </div>
      </div>
    );
  }
  function openSave() {
    setViewName("");
    setModal("Save view");
  }
  function close() {
    setModal("");
  }
  const labelNew = page.slice(0, -1).toLowerCase();
  function renderPage(page: string) {
    return page === "Automations" ? (
      <Automations db={db} update={update} edit={edit} create={create} />
    ) : page === "Profile" ? (
      <Profile />
    ) : page === "Security" ? (
      <Security />
    ) : page === "Teams" ? (
      <Teams key={team?.id} />
    ) : page === "Integrations" ? (
      <Integrations />
    ) : page === "Import" ? (
      <div className="scroll settings-page">
        <div className="settings-column">
          <h2>Import &amp; export</h2>
          <div className="card">
            <div className="setting">
              <span>
                Import issues
                <small>Use an issue CSV exported from Linear</small>
              </span>
              <button
                className="display"
                disabled={viewer}
                onClick={importIssues}
              >
                Import from Linear
              </button>
            </div>
            <div className="setting">
              <span>
                Export workspace
                <small>Download issues, projects and documents as JSON</small>
              </span>
              <button
                className="display"
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(db)], {
                      type: "application/json",
                    }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "near.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 10000);
                }}
              >
                Export
              </button>
            </div>
          </div>
        </div>
      </div>
    ) : page === "History" ? (
      <History db={db} edit={edit} />
    ) : page === "Assistant" ? (
      <Assistant db={db} edit={edit} create={create} />
    ) : page === "Timeline" ? (
      <Timeline
        db={db}
        edit={edit}
        project={(n) => openRecord("Projects", n)}
        create={create}
      />
    ) : operations.includes(page) ? (
      <Operations
        key={page}
        page={page}
        db={db}
        edit={edit}
        update={update}
        create={create}
        openDocument={(n) => openRecord("Documents", n)}
        theme={theme}
        chooseTheme={chooseTheme}
      />
    ) : page === "Home" ? (
      <TeamHome
        db={db}
        name={teamName}
        go={go}
        openDocument={(n) => openRecord("Documents", n)}
        openMembers={() => go(team ? "Teams" : "Members")}
        update={update}
      />
    ) : planningPages.includes(page) ? (
      <Insights
        key={page}
        db={db}
        edit={edit}
        report={page === "Reports"}
        update={update}
      />
    ) : listPages.includes(page) ? (
      records(page)
    ) : isProject && tab === overview ? (
      <ProjectOverview
        db={db}
        name={name}
        edit={edit}
        update={update}
        openDocument={(n) => openRecord("Documents", n)}
        editProject={() => openRecord("Projects", name)}
      />
    ) : (
      renderGroups()
    );
  }
  const scene = {
    // A project overview is a different screen; the issue tabs share their rows.
    place: [page, via, custom, isProject && tab === overview].join("|"),
    issue: opened?.id ?? 0,
    spot: isList ? -1 : spot,
    board,
    rows: isList
      ? ""
      : grouped
          .map(
            ({ g, rows }) =>
              g + ":" + (hidden.includes(g) ? "-" : rows.map((i) => i.id)),
          )
          .join("|"),
  };
  return (
    <div
      className={
        "app " + (viewer ? "viewer " : "") + (team ? "team-active " : "")
      }
    >
      {sideShown && (
        <>
          <div
            className={"side-shield" + (sideLeaving ? " leaving" : "")}
            onClick={() => setSide(false)}
          />
          {sidebar}
        </>
      )}
      <div
        className="app-frame"
        inert={!!setting}
        aria-hidden={!!setting || undefined}
      >
        <main
          ref={mainRef}
          className={opened && page === "Inbox" ? "split" : ""}
        >
          <div className="main-pane" hidden={!!opened && page !== "Inbox"}>
            <header>
              <button
                aria-label="Toggle sidebar"
                className="sidebar-toggle"
                onClick={() => setSide(!side)}
              >
                {side ? <PanelLeft /> : <Menu />}
              </button>
              {inTeam && (
                <>
                  <button className="crumb" onClick={() => go("Home")}>
                    {teamIcon}
                    {teamName}
                  </button>
                  <span className="crumb-mark">›</span>
                </>
              )}
              <h1 title={heading}>
                {isProject && <ProjectIcon db={db} name={name} />}
                {heading}
              </h1>
              {isProject && (
                <button
                  title="Favorite"
                  aria-label={"Favorite " + name}
                  onClick={() =>
                    update({ ...db, favorites: toggle(db.favorites, name) })
                  }
                >
                  <Star
                    size={14}
                    fill={db.favorites.includes(name) ? "#efb550" : "none"}
                    color={db.favorites.includes(name) ? "#efb550" : undefined}
                  />
                </button>
              )}
              {!isList && (
                <button
                  title="View actions"
                  aria-label="View actions"
                  onClick={(e) => popup(e, "View actions")}
                >
                  <MoreIcon />
                </button>
              )}
              <span className="grow" />
              {team && (
                <button
                  className="presence"
                  title={team.name + " · " + team.role}
                  onClick={manageTeams}
                >
                  <i className={"dot " + (connected ? "online-dot" : "")} />
                  <span className="people-count">
                    {connected ? online.length + " online" : "Reconnecting"}
                  </span>
                  {viewer ? "View only" : <Users size={14} />}
                </button>
              )}
              {!isList && (
                <>
                  <button
                    className="primary header-add"
                    onClick={() => create()}
                  >
                    <Plus />
                    <span>New issue</span>
                  </button>
                </>
              )}
              {page === "Inbox" ? (
                <button className="read-all" onClick={() => markRead()}>
                  <CheckCheck />
                  Mark all as read
                </button>
              ) : (
                isList &&
                !planning && (
                  <button
                    className="primary"
                    onClick={() =>
                      page === "Views"
                        ? openSave()
                        : openRecord(page as RecordKind)
                    }
                  >
                    <Plus />
                    New {labelNew}
                  </button>
                )
              )}
            </header>
            {page === "Projects" && (
              <div className="toolbar">
                <div className="tabs">
                  <button
                    className="active"
                    onClick={() =>
                      document.querySelector(".scroll")?.scrollTo(0, 0)
                    }
                  >
                    <span>All projects</span>
                  </button>
                </div>
              </div>
            )}
            {!isList && (
              <div className="toolbar">
                <div className="tabs" ref={tabsRef}>
                  {(isProject ? [overview, ...tabOrder] : tabOrder).map((t) => (
                    <button
                      key={t}
                      className={t === tab && !custom ? "active" : ""}
                      onClick={() => {
                        if (custom) go(page);
                        setTab(t);
                        setHidden([]);
                      }}
                    >
                      <span>{t}</span>
                    </button>
                  ))}
                  {db.views
                    .filter((v) => v.scope === page)
                    .map((v) => (
                      <button
                        key={v.name}
                        className={custom === v.name ? "active" : ""}
                        onClick={() => go(page, v)}
                      >
                        <ViewsIcon />
                        <span className="trim">{v.name}</span>
                      </button>
                    ))}
                </div>
                <span className="grow" />
                <button
                  className="round"
                  aria-label="Filter"
                  title="Filter (F)"
                  onClick={(e) => popup(e, "Filter")}
                >
                  <FilterIcon />
                </button>
                <button
                  className="round"
                  aria-label="Display"
                  title="Display options"
                  onClick={(e) => popup(e, "Display")}
                >
                  <DisplayIcon />
                </button>
                <button
                  className="round"
                  title="View overview"
                  aria-label="View overview"
                  aria-pressed={summary}
                  onClick={() => setSummary(!summary)}
                >
                  <PanelIcon />
                </button>
              </div>
            )}
            {!isList && !!Object.keys(filter).length && (
              <div className="filter-bar">
                {Object.entries(filter).map(([k, v]) => {
                  const plain = v === "yes";
                  const label = plain ? "Issue" : fieldTitle[k as Field];
                  const value = plain
                    ? k === "soon"
                      ? "Due soon or in progress"
                      : k[0].toUpperCase() + k.slice(1)
                    : k === "status"
                      ? stage(db, v)
                      : v || "None";
                  return (
                    <span className="filter-chip" key={k}>
                      <span>{label}</span>
                      <span>is</span>
                      <span className="trim">{value}</span>
                      <button
                        aria-label={"Remove filter " + label}
                        onClick={() => {
                          const next = { ...filter };
                          delete next[k as keyof Filters];
                          setFilter(next);
                        }}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
                <button
                  className="round"
                  aria-label="Add filter"
                  onClick={(e) => popup(e, "Filter")}
                >
                  <Plus size={14} />
                </button>
                <span className="grow" />
                <button onClick={() => setFilter({})}>Clear</button>
                <button onClick={openSave} className="save-view">
                  Save
                </button>
              </div>
            )}
            <div className="body">
              {renderPage(page)}
              {!isList && summary && (
                <div className="summary">
                  <h3>
                    Overview
                    <button onClick={() => setSummary(false)}>
                      <X />
                    </button>
                  </h3>
                  <strong>{heading}</strong>
                  <p>
                    {isProject &&
                      db.projects.find((p) => p.name === name)?.description}
                  </p>
                  <p>
                    {listing.filter((i) => i.status === "Done").length} of{" "}
                    {listing.length} issues completed
                  </p>
                  {statuses.map((s) => (
                    <button
                      key={s}
                      onClick={() => setFilter({ ...filter, status: s })}
                    >
                      <Status value={s} />
                      {stage(db, s)}
                      <span className="grow" />
                      {listing.filter((i) => i.status === s).length}
                    </button>
                  ))}
                  <hr />
                  <p>Assignees</p>
                  {db.people.map((p) => (
                    <button
                      key={p.name}
                      onClick={() => setFilter({ ...filter, assignee: p.name })}
                    >
                      <Avatar db={db} name={p.name} />
                      {p.name}
                      <span className="grow" />
                      {listing.filter((i) => i.assignee === p.name).length}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {opened && (
            <IssuePage
              key={opened.id}
              db={db}
              item={opened}
              save={save}
              close={closeIssue}
              remove={() => void discard(opened)}
              open={edit}
              create={create}
              position={
                !isList && spot >= 0
                  ? spot + 1 + " / " + flat.length
                  : undefined
              }
              step={!isList && spot >= 0 ? stepIssue : undefined}
              lead={
                <button
                  aria-label="Toggle sidebar"
                  className="sidebar-toggle"
                  onClick={() => setSide(!side)}
                >
                  {side ? <PanelLeft /> : <Menu />}
                </button>
              }
              actions={
                !viewer && (
                  <button
                    aria-label="Issue actions"
                    onClick={(e) => popup(e, "Actions", opened.id)}
                  >
                    <Ellipsis />
                  </button>
                )
              }
            />
          )}
        </main>
        <div className="dock">
          {!session.cloud && (
            <button aria-label="Ask agent" onClick={() => go("Assistant")}>
              <AgentIcon />
              Agent
            </button>
          )}
          <button
            aria-label="Workspace history"
            title="History"
            onClick={() => go("History")}
          >
            <HistoryIcon size={14} />
          </button>
        </div>
      </div>
      <Stage root={mainRef} scene={scene} />
      {settingsWindow}
      {shownMenu && popover(shownMenu)}
      {modal === "Import CSV" && (
        <ImportDialog
          db={db}
          update={update}
          close={close}
          done={(count) => {
            go("Issues");
            notify("Imported " + count + " issues");
          }}
        />
      )}
      {draft && (
        <IssueEditor
          key={draft.id}
          item={draft}
          db={db}
          save={save}
          close={() => setDraft(null)}
          again={(i) => {
            setDraft({
              ...i,
              id: Math.max(i.id + 1, nextId(db)),
              title: "",
              description: "",
              files: undefined,
              repeat: undefined,
            });
          }}
        />
      )}
      {modal && ["Commands", "Search"].includes(modal) && (
        <Modal name={modal} onClose={close} style="search">
          <div className="query">
            <Search size={19} />
            <input
              autoFocus
              value={query}
              aria-label="Search input"
              placeholder={
                modal === "Commands"
                  ? "Type a command or search…"
                  : "Search issues and projects…"
              }
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const target = Math.max(
                    0,
                    Math.min(
                      results.length - 1,
                      index + (e.key === "ArrowUp" ? -1 : 1),
                    ),
                  );
                  setIndex(target);
                  document
                    .getElementById("hit" + target)
                    ?.scrollIntoView({ block: "nearest" });
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  results[index]?.run();
                }
              }}
            />
            <button onClick={close}>Esc</button>
          </div>
          <div className="results" ref={resultsRef}>
            {results.map((r, j) => (
              <button
                id={"hit" + j}
                className={index === j ? "selected" : ""}
                key={j}
                onClick={r.run}
              >
                {r.icon}
                <span className="trim">{r.text}</span>
              </button>
            ))}
            {!results.length && <p>No results</p>}
          </div>
        </Modal>
      )}
      {modal === "Shortcuts" && (
        <Modal name="Keyboard shortcuts" onClose={close}>
          <Heading name="Keyboard shortcuts" close={close} />
          <div className="pad shortcuts">
            {shortcutList.map(([text, key]) => (
              <div key={key}>
                {text}
                <kbd>{key}</kbd>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {modal === "Save view" && (
        <Modal name={modal} onClose={close}>
          <Heading name={modal} close={close} />
          <form
            className="pad"
            onSubmit={(e) => {
              e.preventDefault();
              const n = viewName.trim();
              if (!n || db.views.some((v) => v.name === n)) return;
              const v = {
                name: n,
                filters: isList ? {} : filter,
                scope: isList ? "Issues" : page,
                tab: isList ? tabs[0] : tab,
                board,
                group,
                order,
              };
              update({ ...db, views: [...db.views, v] });
              go(v.scope, v);
            }}
          >
            <input
              autoFocus
              required
              aria-label="View name"
              value={viewName}
              onChange={(e) => setViewName(e.target.value)}
              placeholder="View name"
            />
            <p>
              {db.views.some((v) => v.name === viewName.trim())
                ? "Name already in use"
                : isList
                  ? "All issues. Set filters on the Issues page to save a filtered view."
                  : heading + " · " + tab + " · " + listing.length + " issues"}
            </p>
            <button className="primary">Save view</button>
          </form>
        </Modal>
      )}
      {listPages.includes(modal) && (
        <RecordEditor
          kind={modal as RecordKind}
          db={db}
          name={record}
          update={update}
          close={close}
        />
      )}
      {shownToast && (
        <div
          key={shownToast}
          role="status"
          className={"toast" + (toastLeaving ? " leaving" : "")}
        >
          {shownToast}
        </div>
      )}
    </div>
  );
}
