"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, signOut, useSession } from "next-auth/react";
import {
  LayoutGrid,
  Workflow,
  CalendarDays,
  Users,
  MessageSquare,
  ListTodo,
  FolderOpen,
  Sparkles,
  Settings,
  Search,
  Bell,
  Plus,
  ChevronDown,
  ChevronRight,
  X,
  MoreHorizontal,
  LockKeyhole,
  LogOut,
  Send,
  FileText,
  Receipt,
  Wallet,
  RefreshCw,
  Menu,
  Download,
  Clock,
  Mail,
} from "lucide-react";
import api, { isFreshAuthError } from "@/lib/axios";
import {
  FitList,
  FitTable,
  PageHeading,
  TopbarActions,
} from "@/components/fit";
import {
  deskGet,
  deskPeek,
  deskWrite,
  Context,
  Row,
  Location,
  str,
  nameOf,
  formatDate,
  time,
  money,
  errorMessage,
} from "@/lib/desk";

const nav = [
  ["Overview", "", LayoutGrid],
  ["Workflows", "workflows", Workflow],
  ["Calendar", "calendar", CalendarDays],
  ["Customers", "customers", Users],
  ["Inbox", "inbox", MessageSquare],
  ["Tasks", "tasks", ListTodo],
  ["Office", "office", FolderOpen],
  ["Kora", "kora", Sparkles],
] as const;
const descriptions: Record<string, string> = {
  overview: "Live reception work, next actions and shared priorities.",
  workflows:
    "Start guided Front Desk workflows for customers, appointments and daily operations.",
  calendar:
    "Manage your shared appointments, with live availability validation.",
  customers: "Find customer records, contact details and upcoming bookings.",
  tasks: "Shared location work and tasks assigned to you, in one clear view.",
  office:
    "Create, organize and access the files and records that support your day.",
  documents: "Create and manage documents, forms and shared Front Desk files.",
  invoices: "Review, issue and collect authorized customer invoices.",
  expenses: "Capture receipts and submit reviewed expense drafts.",
  settings: "Manage your personal Front Desk account and station preferences.",
  inbox: "Stay connected to your shared reception conversations.",
  email: "Manage the assigned reception mailbox and customer emails.",
};
function Badge({ value }: { value: unknown }) {
  const s = str(value) || "draft";
  return (
    <span
      className={`badge ${/completed|active|paid|sent|final|succeeded/.test(s) ? "green" : /pending|blocked|overdue|failed|no_show/.test(s) ? "amber" : "blue"}`}
    >
      {(
        {
          upcoming: "Confirmed",
          started: "Checked in",
          ongoing: "In service",
        } as Record<string, string>
      )[s] || s.replaceAll("_", " ")}
    </span>
  );
}
function Panel({
  title,
  children,
  action,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-heading">
          <h3>{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
function Empty({
  text = "No records yet",
  detail = "Records in your permitted organization and locations will appear here.",
}: {
  text?: string;
  detail?: string;
}) {
  return (
    <div className="empty">
      <FolderOpen size={25} />
      <h3>{text}</h3>
      <p>{detail}</p>
    </div>
  );
}
function Stats({ items }: { items: [string, number, string][] }) {
  return (
    <div className="stats">
      {items.map(([title, value, label], i) => (
        <div className={`stat stat-${i}`} key={title}>
          <span>{title}</span>
          <span className="stat-icon">
            {i % 2 ? <ListTodo size={16} /> : <CalendarDays size={16} />}
          </span>
          <div className="stat-value">
            {value}
            <Badge value={label} />
          </div>
          <small>Current permitted workspace</small>
          <svg
            viewBox="0 0 230 28"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={`M0 25 Q30 25 55 19 T100 22 T145 13 T190 16 T230 ${5 + i * 3}`}
            />
          </svg>
        </div>
      ))}
    </div>
  );
}
function Field({
  label,
  name,
  value,
  options,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  value?: unknown;
  options?: { value: string; label: string }[];
  type?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} defaultValue={str(value)} required={required}>
          <option value="">Select {label.toLowerCase()}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea
          name={name}
          defaultValue={str(value)}
          rows={4}
          required={required}
        />
      ) : (
        <input
          name={name}
          type={type}
          defaultValue={str(value)}
          required={required}
          min={type === "number" ? "0" : undefined}
          step={type === "number" ? "0.01" : undefined}
        />
      )}
    </label>
  );
}

export function DeskApp({ path }: { path: string[] }) {
  const router = useRouter(),
    { data: session } = useSession();
  const section = path[0] || "overview",
    sub = path[1],
    isNew = sub === "new",
    editing = path[2] === "edit",
    detailId = sub && !isNew ? sub : undefined;
  const [taskDetail, setTaskDetail] = useState<Row | null>(null);
  const [orgs, setOrgs] = useState<(Location & { locations: Location[] })[]>(
      [],
    ),
    [org, setOrg] = useState(""),
    [ctx, setCtx] = useState<Context | null>(null);
  const [processes, setProcesses] = useState<Row[]>([]);
  const [records, setRecords] = useState<Row[]>([]),
    [appointments, setAppointments] = useState<Row[]>([]),
    [tasks, setTasks] = useState<Row[]>([]),
    [customers, setCustomers] = useState<Row[]>([]),
    [templates, setTemplates] = useState<string[]>([]);
  const [busy, setBusy] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [sort, setSort] = useState("updated");
  const [plus, setPlus] = useState(false),
    [notifications, setNotifications] = useState(false),
    [profile, setProfile] = useState(false),
    [mobile, setMobile] = useState(false),
    [modal, setModal] = useState<string | null>(null),
    [pending, setPending] = useState<{
      title: string;
      summary: string;
      run: () => Promise<void>;
    } | null>(null);
  const [location, setLocation] = useState(""),
    [thread, setThread] = useState<Row | null>(null),
    [messages, setMessages] = useState<Row[]>([]),
    [reply, setReply] = useState(""),
    [chat, setChat] = useState<{ role: string; content: string }[]>([]),
    [calendarDate, setCalendarDate] = useState(() =>
      new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10),
    ),
    [calendarView, setCalendarView] = useState("week"),
    [taskTab, setTaskTab] = useState("shared"),
    [workflowTab, setWorkflowTab] = useState("templates");
  const [locked, setLocked] = useState(false),
    [stationId, setStationId] = useState("");
  const [operationId, setOperationId] = useState("");
  // A sensitive action answered "sign in again" keeps the page and retries after the password is confirmed.
  const [reauth, setReauth] = useState<{
    run: () => Promise<unknown>;
    success: string;
  } | null>(null);
  const [reauthError, setReauthError] = useState("");
  const [threadForm, setThreadForm] = useState(false);
  const allowed = useCallback(
    (p: string) =>
      !!ctx &&
      (ctx.permissions.includes("*") ||
        ctx.permissions.includes(p) ||
        ctx.permissions.includes(p.split(".")[0] + ".*")),
    [ctx],
  );
  useEffect(() => {
    let active = true;
    const applyOrgs = (rows: (Location & { locations: Location[] })[]) => {
      setOrgs(rows);
      setOrg((current) =>
        rows.some((r) => r._id === current) ? current : rows[0]?._id || "",
      );
    };
    // The organization is needed before anything else loads: take the last answer at once.
    const cached = deskPeek<(Location & { locations: Location[] })[]>(
      "/memberships",
      "",
    );
    if (cached?.length) queueMicrotask(() => active && applyOrgs(cached));
    deskGet<(Location & { locations: Location[] })[]>("/memberships", "")
      .then((rows) => {
        if (!active) return;
        applyOrgs(rows);
        if (!rows.length)
          setError(
            "No active Front Desk membership. Contact your business owner.",
          );
      })
      .catch((e) => active && setError(errorMessage(e)));
    let id = localStorage.getItem("novya-desk-device");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("novya-desk-device", id);
    }
    queueMicrotask(() => setStationId(id!));
    return () => {
      active = false;
    };
  }, []);
  const reload = useCallback(async () => {
    if (!org) {
      setBusy(false);
      return;
    }
    setError("");
    const resource = ["overview", "calendar"].includes(section)
      ? "appointments"
      : section === "inbox"
        ? "threads"
        : section === "office"
          ? "documents"
          : section;
    const anchor = new Date(calendarDate + "T00:00:00");
    const range =
      resource === "appointments" && section === "calendar"
        ? "?from=" +
          encodeURIComponent(new Date(+anchor - 7 * 86400000).toISOString()) +
          "&to=" +
          encodeURIComponent(new Date(+anchor + 35 * 86400000).toISOString())
        : "";
    const listPath =
      section === "settings" || section === "kora"
        ? null
        : "/" + resource + (resource === "workflows" ? "" : range);
    const detailPath =
      detailId &&
      [
        "calendar",
        "customers",
        "tasks",
        "workflows",
        "documents",
        "invoices",
        "expenses",
      ].includes(section)
        ? "/records/" + section + "/" + detailId
        : null;
    const taskDetailPath =
      section === "tasks" && detailId ? "/tasks/" + detailId + "/detail" : null;
    const applyContext = (context: Context) => {
      setCtx(context);
      setLocation(
        (current) =>
          str(context.shift?.location_id) ||
          (context.locations.some((l) => l._id === current)
            ? current
            : context.locations[0]?._id || ""),
      );
      setLocked(!!context.shift?.lockedAt);
    };
    const applyList = (list: unknown, selected?: Row | null) => {
      if (!listPath) {
        setRecords([]);
        return;
      }
      let rows: Row[];
      if (resource === "workflows") {
        const result = list as { templates: string[]; runs: Row[] };
        setTemplates(result.templates);
        rows = result.runs;
      } else {
        rows = list as Row[];
        if (resource === "appointments") setAppointments(rows);
        if (resource === "tasks") setTasks(rows);
        if (resource === "customers") setCustomers(rows);
      }
      setRecords(
        selected
          ? [...rows.filter((r) => r._id !== selected._id), selected]
          : rows,
      );
    };
    const applyOverview = (tasks: Row[], runs: Row[]) => {
      setTasks(tasks);
      setProcesses(runs);
    };

    // Show the last answer at once; the requests below replace it when they return.
    const cachedContext = deskPeek<Context>("/context", org);
    const cachedList = listPath ? deskPeek<unknown>(listPath, org) : null;
    const cachedDetail = detailPath ? deskPeek<Row>(detailPath, org) : null;
    const cachedTaskDetail = taskDetailPath
      ? deskPeek<Row | null>(taskDetailPath, org)
      : null;
    const cachedOverview =
      section === "overview"
        ? {
            tasks: deskPeek<Row[]>("/tasks", org),
            runs: deskPeek<{ runs: Row[] }>("/workflows", org)?.runs,
          }
        : null;
    const warm =
      !!cachedContext &&
      (!listPath || cachedList !== undefined) &&
      (!detailPath || !!cachedDetail) &&
      (!taskDetailPath || cachedTaskDetail !== undefined) &&
      (!cachedOverview || (!!cachedOverview.tasks && !!cachedOverview.runs));
    if (warm) {
      applyContext(cachedContext!);
      applyList(cachedList, cachedDetail);
      if (taskDetailPath) setTaskDetail(cachedTaskDetail ?? null);
      if (cachedOverview)
        applyOverview(cachedOverview.tasks!, cachedOverview.runs!);
      setBusy(false);
    } else setBusy(true);

    try {
      // Independent requests go out together instead of one after another.
      const [context, list, selected, taskDetail, overview] = await Promise.all(
        [
          // Applied as soon as it arrives: a locked station refuses the other requests,
          // and the unlock screen must still appear.
          deskGet<Context>("/context", org).then((value) => {
            applyContext(value);
            return value;
          }),
          listPath ? deskGet<unknown>(listPath, org) : Promise.resolve(null),
          detailPath ? deskGet<Row>(detailPath, org) : Promise.resolve(null),
          taskDetailPath
            ? deskGet<Row | null>(taskDetailPath, org)
            : Promise.resolve(null),
          section === "overview"
            ? Promise.all([
                deskGet<Row[]>("/tasks", org),
                deskGet<{ runs: Row[] }>("/workflows", org),
              ])
            : Promise.resolve(null),
        ] as const,
      );
      applyList(list, selected);
      if (taskDetailPath) setTaskDetail(taskDetail);
      if (overview) applyOverview(overview[0], overview[1].runs);
      if (
        section === "customers" &&
        detailId &&
        context.permissions.some((p) =>
          ["*", "calendar.*", "calendar.read"].includes(p),
        )
      )
        setAppointments(
          await deskGet<Row[]>("/customers/" + detailId + "/appointments", org),
        );
      if ((isNew || editing) && ["calendar", "invoices"].includes(section))
        setCustomers(await deskGet<Row[]>("/customers", org));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [org, section, isNew, editing, detailId, calendarDate]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  useEffect(() => {
    queueMicrotask(() => {
      setQuery("");
      setStatus("");
      setThread(null);
      setMessages([]);
      setPlus(false);
      setMobile(false);
      setOperationId(crypto.randomUUID());
    });
  }, [section, sub]);
  useEffect(() => {
    if (!ctx?.shift || locked) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setLocked(true);
        void deskWrite(
          `/shifts/${ctx.shift!._id}/lock`,
          {},
          org,
          "post",
          "/business/desk",
        );
      }, 5 * 60000);
    };
    reset();
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [ctx?.shift, locked, org]);
  useEffect(() => {
    if (!org) return;
    const timer = setInterval(() => {
      deskGet<Context>("/context", org)
        .then((context) => {
          setCtx(context);
          if (context.shift?.lockedAt) setLocked(true);
        })
        .catch((err) => {
          const status = (err as { response?: { status?: number } }).response
            ?.status;
          if (status === 401 || status === 403) {
            setRecords([]);
            setCustomers([]);
            setTasks([]);
            setAppointments([]);
            setChat([]);
            void signOut({ callbackUrl: "/login?error=access_changed" });
          }
        });
    }, 60000);
    return () => clearInterval(timer);
  }, [org]);
  useEffect(() => {
    if (!modal && !pending) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const controls = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)",
        ) || [],
      );
    controls()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        setModal(null);
        setPending(null);
      }
      if (event.key === "Tab") {
        const items = controls(),
          first = items[0],
          last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [modal, pending, saving]);
  const row = records.find((r) => r._id === detailId);
  async function mutate(
    run: () => Promise<unknown>,
    success = "Changes saved",
  ) {
    setSaving(true);
    setError("");
    try {
      await run();
      setNotice(success);
      setModal(null);
      setPending(null);
      await reload();
    } catch (e) {
      if (isFreshAuthError(e)) {
        setReauthError("");
        setReauth({ run, success });
      } else setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  async function confirmIdentity(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password"));
    const email = ctx?.operator.email || session?.user.email || "";
    setSaving(true);
    setReauthError("");
    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    }).catch(() => null);
    setSaving(false);
    if (!result || result.error) {
      setReauthError("The password was not accepted. Try again.");
      return;
    }
    const retry = reauth;
    setReauth(null);
    if (retry) await mutate(retry.run, retry.success);
  }
  function confirm(
    title: string,
    summary: string,
    run: () => Promise<unknown>,
  ) {
    setError("");
    setPending({
      title,
      summary,
      run: async () => {
        await mutate(run);
      },
    });
  }
  async function openThread(t: Row) {
    setThread(t);
    try {
      setMessages(
        (await deskGet<Row[]>(`/threads/${t._id}/messages`, org)).reverse(),
      );
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const filtered = records
    .filter(
      (r) =>
        (!query ||
          JSON.stringify(r).toLowerCase().includes(query.toLowerCase())) &&
        (!status || r.status === status),
    )
    .sort((a, b) =>
      sort === "name"
        ? nameOf(a.name || a.title).localeCompare(nameOf(b.name || b.title))
        : str(b.updatedAt).localeCompare(str(a.updatedAt)),
    );
  const title =
    section === "overview"
      ? "Front Desk overview"
      : section === "tasks"
        ? "Front Desk Tasks"
        : section[0].toUpperCase() + section.slice(1);
  const headerTitle =
    nav.find(
      ([, href]) => href === (section === "overview" ? "" : section),
    )?.[0] ||
    (["documents", "invoices", "expenses"].includes(section)
      ? "Office"
      : title);
  function exportDocument(doc: Row) {
    const content = doc.content as { text?: string };
    const blob = new Blob(
        [content?.text || JSON.stringify(doc.content, null, 2)],
        { type: "text/plain" },
      ),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = str(doc.title) + ".txt";
    a.click();
    URL.revokeObjectURL(url);
  }
  async function submitForm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget),
      receiptFile = formData.get("receipt");
    const b = Object.fromEntries(
      [...formData.entries()].filter(([, value]) => typeof value === "string"),
    );
    const revision = row?.__v ?? 0;
    const submit = async () => {
      let target = `/${section}`,
        payload: object = b,
        method: "post" | "patch" = "post",
        prefix = "/front-desk";
      if (section === "customers") {
        payload = { ...b, revision };
        if (editing) {
          target += "/" + row?._id;
          method = "patch";
        }
      }
      if (section === "calendar") {
        target = editing
          ? `/appointments/${row?._id}/reschedule`
          : "/appointments";
        payload = {
          ...b,
          // A reschedule keeps the booked customer, service, employee and location.
          ...(editing && row
            ? {
                customer_id: (row.customer as Row)?._id ?? str(row.customer),
                service_id: str(row.service_id),
                employee: (row.employee as Row)?._id ?? str(row.employee),
                location: str(row.location),
              }
            : {}),
          startsAt: new Date(b.startsAt as string).toISOString(),
          confirm: true,
          revision,
          operationId: operationId,
        };
      }
      if (section === "tasks")
        payload = {
          ...b,
          sharedDesk: b.assignment === "shared",
          location_id: location,
          dueAt: b.dueAt
            ? new Date(b.dueAt as string).toISOString()
            : undefined,
        };
      if (section === "workflows") payload = { ...b, location_id: location };
      if (section === "documents") {
        payload = { ...b, location_id: location, revision };
        if (editing) {
          target += "/" + row?._id;
          method = "patch";
        }
      }
      if (section === "expenses") {
        let receipt_id;
        if (receiptFile instanceof File && receiptFile.size) {
          const upload = new FormData();
          upload.append("file", receiptFile);
          receipt_id = (
            await api.post("/front-desk/receipts", upload, {
              headers: {
                "Content-Type": "multipart/form-data",
                "X-Organization-Id": org,
              },
            })
          ).data.data._id;
        }
        payload = {
          ...b,
          amount: Number(b.amount),
          location_id: location,
          receipt_id,
        };
      }
      if (section === "invoices") {
        target = "/invoices";
        prefix = "/business/finance";
        payload = {
          customer_id: b.customer_id,
          location_id: location,
          lines: [{ service_id: b.service_id, quantity: Number(b.quantity) }],
          dueAt: b.dueAt,
          taxRate: 0,
        };
      }
      if (section === "email")
        payload = { ...b, confirm: true, operationId: operationId };
      const saved = await deskWrite(target, payload, org, method, prefix);
      if (section === "email" && saved.emailDelivery?.status === "failed")
        throw new Error(
          saved.emailDelivery.error ||
            "Email was not delivered. A server draft was preserved.",
        );
      router.push("/" + section);
      return undefined;
    };
    confirm(
      editing
        ? "Save these changes?"
        : `Create ${section === "calendar" ? "appointment" : section === "email" ? "and send email" : section.replace(/s$/, "")}?`,
      Object.entries(b)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k.replaceAll("_", " ")}: ${v}`)
        .join("\n") +
        (section === "calendar"
          ? "\nAvailability is revalidated on confirmation. Payment and notification state remain separate."
          : section === "expenses"
            ? "\nThis saves a draft for Finance review."
            : ""),
      submit,
    );
  }
  function FormPage() {
    const options = (rows: { _id: string; name?: unknown }[]) =>
      rows.map((r) => ({ value: r._id, label: nameOf(r.name) }));
    const item = row || ({} as Row);
    const headings: Record<string, string> = {
      calendar: "appointment",
      customers: "customer",
      tasks: "task",
      workflows: "process",
      documents: "document",
      invoices: "invoice",
      expenses: "expense",
      email: "email",
    };
    return (
      <form
        id="desk-form"
        onSubmit={submitForm}
        key={
          row ? `${row._id}:${str(row.startsAt)}:${str(row.updatedAt)}` : "new"
        }
      >
        <PageHeading
          header={headerTitle}
          title={`${
            editing
              ? "Edit"
              : section === "workflows"
                ? "Start"
                : section === "expenses"
                  ? "Capture"
                  : "New"
          } ${headings[section]}`}
          description="Review the details before confirming your changes."
          back={{ href: "/" + section, label: title }}
          actions={
            <>
              <Link className="button" href={"/" + section}>
                Cancel
              </Link>
              <button
                className="primary"
                type="submit"
                form="desk-form"
                disabled={saving}
              >
                {editing
                  ? "Review changes"
                  : section === "workflows"
                    ? "Start process"
                    : section === "email"
                      ? "Preview email"
                      : "Review & create"}
              </button>
            </>
          }
        />
        {section === "customers" && (
          <>
            <Panel title="Personal information">
              <div className="form-grid">
                <Field
                  label="Full name"
                  name="name"
                  value={item.name}
                  required
                />
                <Field
                  label="Email"
                  name="email"
                  type="email"
                  value={item.email}
                />
                <Field label="Phone" name="phone" value={item.phone} />
                <Field
                  label="Location"
                  name="location"
                  value={item.location || location}
                  options={options(ctx?.locations || [])}
                  required
                />
              </div>
            </Panel>
            <Panel title="Preferences & assignment">
              <div className="form-grid">
                <Field
                  label="Preferred service"
                  name="preferredService"
                  value={(item.preferences as Record<string, string>)?.service}
                />
                <Field
                  label="Preferred employee"
                  name="preferredEmployee"
                  value={(item.preferences as Record<string, string>)?.employee}
                />
                <Field
                  label="Contact channel"
                  name="contactChannel"
                  value={
                    (item.preferences as Record<string, string>)
                      ?.contactChannel || "email"
                  }
                  options={["email", "phone", "sms"].map((v) => ({
                    value: v,
                    label: v,
                  }))}
                />
              </div>
            </Panel>
            <Panel title="Operational notes">
              <Field
                label="Notes"
                name="notes"
                type="textarea"
                value={item.notes}
              />
              <small>
                Record service-related information only. Marketing consent
                requires a separate verified source.
              </small>
            </Panel>
          </>
        )}
        {section === "calendar" && editing && (
          <>
            <Panel title="Booked customer & service">
              <dl>
                {[
                  ["Customer", nameOf(item.customer)],
                  ["Service", str(item.service)],
                  ["Employee", nameOf(item.employee)],
                  [
                    "Current time",
                    `${formatDate(item.startsAt)} ${time(item.startsAt)}–${time(item.endsAt)}`,
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v || "—"}</dd>
                  </div>
                ))}
              </dl>
              <small>
                Rescheduling keeps the customer, service, employee and location.
                To change them, cancel and book again.
              </small>
            </Panel>
            <Panel title="New time">
              <div className="form-grid">
                <Field
                  label="Date & time (your local timezone)"
                  name="startsAt"
                  type="datetime-local"
                  value={
                    item.startsAt
                      ? new Date(
                          +new Date(str(item.startsAt)) -
                            new Date().getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 16)
                      : undefined
                  }
                  required
                />
              </div>
              <p className="muted">
                The employee&apos;s schedule and other bookings are checked
                again when you confirm.
              </p>
            </Panel>
            <Panel title="Details & notification">
              <Field
                label="Booking notes"
                name="bookingNotes"
                type="textarea"
                value={item.bookingNotes}
              />
            </Panel>
          </>
        )}
        {section === "calendar" && !editing && (
          <>
            <Panel title="Customer & service">
              <div className="form-grid">
                <Field
                  label="Customer"
                  name="customer_id"
                  value={
                    (item.customer as Row)?._id ||
                    (typeof window !== "undefined"
                      ? new URLSearchParams(window.location.search).get(
                          "customer",
                        )
                      : undefined)
                  }
                  options={options(customers)}
                  required
                />
                <Field
                  label="Service"
                  name="service_id"
                  value={item.service_id}
                  options={options(ctx?.services || [])}
                  required
                />
                <Field
                  label="Employee"
                  name="employee"
                  value={(item.employee as Row)?._id || item.employee}
                  options={options(ctx?.staff || [])}
                  required
                />
              </div>
            </Panel>
            <Panel title="Schedule & assignment">
              <div className="form-grid">
                <Field
                  label="Date & time (your local timezone)"
                  name="startsAt"
                  type="datetime-local"
                  value={
                    item.startsAt
                      ? new Date(
                          +new Date(str(item.startsAt)) -
                            new Date().getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 16)
                      : undefined
                  }
                  required
                />
                <Field
                  label="Location"
                  name="location"
                  value={item.location || location}
                  options={options(ctx?.locations || [])}
                  required
                />
              </div>
              <p className="muted">
                Service duration and price come from the catalog. Employee
                availability and booking conflicts are checked by Calendar.
              </p>
            </Panel>
            <Panel title="Details & notification">
              <Field
                label="Booking notes"
                name="bookingNotes"
                type="textarea"
                value={item.bookingNotes}
              />
              <small>
                Saving a booking does not imply successful payment or customer
                message delivery.
              </small>
            </Panel>
          </>
        )}
        {section === "tasks" && (
          <>
            <Panel title="Task setup">
              <div className="form-grid">
                <Field label="Task title" name="title" required />
                <Field label="Due date" name="dueAt" type="datetime-local" />
              </div>
            </Panel>
            <Panel title="Assignment">
              <div className="form-grid">
                <Field
                  label="Assign to"
                  name="assignment"
                  value="shared"
                  options={[
                    { value: "shared", label: "Front Desk · Shared" },
                    { value: "me", label: "Assigned to me" },
                  ]}
                  required
                />
                <label>
                  Location
                  <input
                    value={
                      ctx?.locations.find((l) => l._id === location)?.name ||
                      "No location"
                    }
                    readOnly
                  />
                </label>
              </div>
            </Panel>
            <Panel title="Description & instructions">
              <Field label="Instructions" name="description" type="textarea" />
            </Panel>
          </>
        )}
        {section === "workflows" && (
          <>
            <Panel title="Process setup">
              <div className="form-grid">
                <Field
                  label="Workflow"
                  name="name"
                  value={
                    typeof window !== "undefined"
                      ? new URLSearchParams(window.location.search).get(
                          "template",
                        )
                      : undefined
                  }
                  options={templates.map((t) => ({ value: t, label: t }))}
                  required
                />
                <Field
                  label="Customer or linked record reference"
                  name="subject"
                  required
                />
                <Field label="Due date" name="dueAt" type="date" />
              </div>
            </Panel>
            <Panel title="Details & notification">
              <Field label="Process notes" name="note" type="textarea" />
              <small>
                This process coordinates work. Changes to a customer, booking or
                payment must be confirmed in its owning record.
              </small>
            </Panel>
          </>
        )}
        {section === "documents" && (
          <>
            <Panel title="Document setup">
              <div className="form-grid">
                <Field
                  label="Document title"
                  name="title"
                  value={item.title}
                  required
                />
                <label>
                  Document status
                  <input value="Draft" readOnly />
                </label>
              </div>
            </Panel>
            <Panel title="Document content">
              <Field
                label="Content"
                name="content"
                type="textarea"
                value={(item.content as Record<string, string>)?.text}
              />
            </Panel>
          </>
        )}
        {section === "invoices" && (
          <>
            <Panel title="Invoice items">
              <div className="form-grid">
                <Field
                  label="Customer"
                  name="customer_id"
                  options={options(customers)}
                  required
                />
                <Field
                  label="Service"
                  name="service_id"
                  options={(ctx?.services || []).map((s) => ({
                    value: s._id,
                    label: `${s.name} · ${money(s.price)}`,
                  }))}
                  required
                />
                <Field
                  label="Quantity"
                  name="quantity"
                  type="number"
                  value={1}
                  required
                />
              </div>
            </Panel>
            <Panel title="Document & processing">
              <div className="form-grid">
                <Field label="Due date" name="dueAt" type="date" required />
                <label>
                  Currency
                  <input readOnly value="EUR" />
                </label>
              </div>
              <p className="muted">
                Catalog prices are enforced by Finance. This creates a draft
                invoice.
              </p>
            </Panel>
          </>
        )}
        {section === "expenses" && (
          <>
            <Panel title="Expense details">
              <div className="form-grid">
                <Field label="Vendor" name="vendor" required />
                <Field
                  label="Category"
                  name="category"
                  options={["office", "software", "marketing", "other"].map(
                    (v) => ({ value: v, label: v }),
                  )}
                  required
                />
                <Field
                  label="Amount (EUR)"
                  name="amount"
                  type="number"
                  required
                />
              </div>
            </Panel>
            <Panel title="Notes & review">
              <label>
                Receipt (PDF, PNG or JPEG · max 5 MB)
                <input
                  type="file"
                  name="receipt"
                  accept="application/pdf,image/png,image/jpeg"
                />
              </label>
              <br />
              <Field
                label="Receipt details / notes"
                name="notes"
                type="textarea"
              />
              <small>
                Verify the vendor, amount and category against the receipt
                before submitting. Finance owns approval and reimbursement.
              </small>
            </Panel>
          </>
        )}
        {section === "email" && (
          <>
            <Panel title="Recipient & subject">
              <div className="form-grid">
                <Field label="To" name="to" type="email" required />
                <Field label="Subject" name="subject" required />
              </div>
            </Panel>
            <Panel title="Message">
              <Field label="Email body" name="body" type="textarea" required />
            </Panel>
          </>
        )}
      </form>
    );
  }
  function Table({ rows = filtered }: { rows?: Row[] }) {
    const columns =
      section === "customers"
        ? ["Customer", "Status", "Contact", "Location", "Updated"]
        : section === "invoices"
          ? ["Invoice", "Status", "Issued", "Due date", "Amount"]
          : section === "expenses"
            ? ["Expense", "Status", "Category", "Date", "Amount"]
            : section === "workflows"
              ? ["Process", "Status", "Subject", "Owner", "Updated"]
              : ["Document", "Status", "Type", "Updated", "Owner"];
    return (
      <Panel className="table-panel fit-grow">
        <div className="panel-heading">
          <h3>All {section === "office" ? "documents" : section}</h3>
          <small>{filtered.length} records</small>
        </div>
        <FitTable
          key={section + query + status + sort}
          cacheKey={"desk-" + section}
          noun="records"
          empty={<Empty />}
          head={
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
              <th>Actions</th>
            </tr>
          }
        >
          {rows.map((r, i) => (
            <tr key={r._id}>
              <td>
                <div className="record-name">
                  <span className={`record-avatar avatar-${i % 5}`}>
                    {section === "customers" ? (
                      str(r.name)
                        .split(" ")
                        .map((v) => v[0])
                        .slice(0, 2)
                        .join("")
                    ) : (
                      <FileText size={14} />
                    )}
                  </span>
                  <div>
                    <Link
                      href={`/${section === "office" ? "documents" : section}/${r._id}`}
                    >
                      {str(r.name || r.title || r.invoiceNo || r.vendor)}
                    </Link>
                    <small>
                      {section === "customers"
                        ? str(r.email)
                        : str(r.run_code || r.expense_code || r._id).slice(-18)}
                    </small>
                  </div>
                </div>
              </td>
              <td>
                <Badge value={r.status} />
              </td>
              <td>
                {section === "customers"
                  ? str(r.phone) || "—"
                  : section === "invoices"
                    ? formatDate(r.issuedAt)
                    : section === "expenses"
                      ? str(r.category)
                      : section === "workflows"
                        ? str((r.input as Record<string, unknown>)?.subject)
                        : str(r.kind)}
              </td>
              <td>
                {section === "customers"
                  ? ctx?.locations.find((l) => l._id === r.location)?.name ||
                    "—"
                  : section === "invoices"
                    ? formatDate(r.dueAt)
                    : formatDate(r.updatedAt || r.date)}
              </td>
              <td>
                {["invoices", "expenses"].includes(section)
                  ? money(r.total || r.amount)
                  : section === "customers" || section === "workflows"
                    ? formatDate(r.updatedAt)
                    : "Front Desk"}
              </td>
              <td>
                <Link
                  className="icon-button"
                  aria-label={`Open ${str(r.name || r.title || r.invoiceNo || r.vendor)}`}
                  href={`/${section === "office" ? "documents" : section}/${r._id}`}
                >
                  <MoreHorizontal size={17} />
                </Link>
              </td>
            </tr>
          ))}
        </FitTable>
      </Panel>
    );
  }
  function Overview() {
    const today = appointments.filter(
      (a) =>
        new Date(str(a.startsAt)).toDateString() === new Date().toDateString(),
    );
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - d.getDay() + 1 + i);
      return d;
    });
    return (
      <>
        {ctx?.incomingHandover && (
          <Panel title="Incoming shift handover">
            <p>
              {nameOf(ctx.incomingHandover.operator_id)} ·{" "}
              {formatDate(ctx.incomingHandover.endedAt)}
            </p>
            <p className="preserve">
              {str((ctx.incomingHandover.handover as { note?: string })?.note)}
            </p>
            <button
              onClick={() =>
                confirm(
                  "Accept shift handover?",
                  "Canonical tasks and appointments will be reloaded. No private context is transferred.",
                  () =>
                    deskWrite(
                      "/handovers/" + ctx.incomingHandover!._id + "/accept",
                      {},
                      org,
                      "post",
                      "/business/desk",
                    ),
                )
              }
            >
              Accept handover
            </button>
          </Panel>
        )}
        <Stats
          items={[
            ["Today's appointments", today.length, "Calendar"],
            [
              "Open processes",
              processes.filter(
                (t) =>
                  !["completed", "cancelled", "failed"].includes(str(t.status)),
              ).length,
              "Shared",
            ],
            [
              "Active shift",
              ctx?.shift ? 1 : 0,
              ctx?.shift ? "active" : "not started",
            ],
            [
              "Unresolved attention",
              tasks.filter((t) => t.status === "blocked").length,
              "Needs review",
            ],
          ]}
        />
        <div className="overview-grid fit-grow">
          <Panel
            title="Today's & upcoming schedule"
            action={<Link href="/calendar">View all →</Link>}
          >
            <div className="date-strip">
              {dates.map((d) => (
                <button
                  key={+d}
                  className={
                    d.toDateString() === new Date().toDateString()
                      ? "selected"
                      : ""
                  }
                  onClick={() => {
                    setCalendarDate(
                      new Date(+d - d.getTimezoneOffset() * 60000)
                        .toISOString()
                        .slice(0, 10),
                    );
                    router.push("/calendar");
                  }}
                >
                  <small>
                    {d.toLocaleDateString("en", { weekday: "short" })}
                  </small>
                  <strong>{d.getDate()}</strong>
                </button>
              ))}
            </div>
            <FitList
              className="fd-rows"
              noun="appointments"
              fallback={5}
              cacheKey="overview-schedule"
            >
              {appointments.map((a) => (
                <Link
                  className="schedule-row"
                  href={`/calendar/${a._id}`}
                  key={a._id}
                >
                  <span className="muted">{time(a.startsAt)}</span>
                  <div>
                    <strong>{nameOf(a.customer) || str(a.title)}</strong>
                    <small>
                      {str(a.service)} · {nameOf(a.employee)}
                    </small>
                  </div>
                  <Badge value={a.status} />
                </Link>
              ))}
            </FitList>
            {!appointments.length && (
              <Empty
                text="Your schedule is clear"
                detail="Upcoming appointments will appear here after they are booked."
              />
            )}
          </Panel>
          <Panel
            title="Front Desk activity"
            action={<Link href="/tasks">View all →</Link>}
          >
            <FitList
              className="fd-rows"
              noun="tasks"
              fallback={5}
              cacheKey="overview-activity"
            >
              {tasks.map((t) => (
                <Link
                  className="activity-row"
                  href={`/tasks/${t._id}`}
                  key={t._id}
                >
                  <span className="activity-icon">
                    <ListTodo size={15} />
                  </span>
                  <div>
                    <strong>{str(t.title)}</strong>
                    <small>
                      {str(t.status)} · {formatDate(t.updatedAt)}
                    </small>
                  </div>
                  <ChevronRight size={13} />
                </Link>
              ))}
            </FitList>
            {!tasks.length && <Empty text="No shared activity yet" />}
          </Panel>
        </div>
        <h3 className="section-label">Attention now</h3>
        <p className="muted section-description">
          Exceptions that need review or a clear next step.
        </p>
        <div className="three-grid fd-attention">
          {[
            [
              "Open shared work",
              "Review unclaimed tasks and take ownership of the next action.",
              "/tasks",
            ],
            [
              "Appointment readiness",
              "Review upcoming arrivals, booking details and customer needs.",
              "/calendar",
            ],
            [
              "Shift continuity",
              "Prepare a handover with open work and a clear next owner.",
              "#handover",
            ],
          ].map(([t, d, href]) => (
            <Panel title={t} key={t}>
              <p>{d}</p>
              {href.startsWith("#") ? (
                <button onClick={() => setModal("handover")}>
                  Prepare handover →
                </button>
              ) : (
                <Link className="button subtle" href={href}>
                  Open overview →
                </Link>
              )}
            </Panel>
          ))}
        </div>
      </>
    );
  }
  function CalendarView() {
    const start = new Date(calendarDate + "T00:00:00");
    if (calendarView === "week")
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const days = Array.from(
      { length: calendarView === "day" ? 1 : 7 },
      (_, i) => {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        return d;
      },
    );
    return (
      <>
        <TopbarActions>
          <div className="segmented">
            {["day", "week", "list"].map((v) => (
              <button
                className={calendarView === v ? "selected" : ""}
                onClick={() => setCalendarView(v)}
                key={v}
              >
                {v}
              </button>
            ))}
          </div>
          <button
            onClick={() =>
              setCalendarDate(
                new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                  .toISOString()
                  .slice(0, 10),
              )
            }
          >
            Today
          </button>
          <input
            aria-label="Calendar date"
            type="date"
            value={calendarDate}
            onChange={(e) => setCalendarDate(e.target.value)}
          />
          <span className="muted">
            Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}
          </span>
          <Link className="button" href="/calendar/new">
            + New appointment
          </Link>
        </TopbarActions>
        {calendarView === "list" ? (
          <Panel title="Upcoming appointments" className="fit-grow">
            <FitList
              className="fd-rows"
              noun="appointments"
              cacheKey="calendar-list"
            >
              {appointments.map((a) => (
                <Link
                  key={a._id}
                  href={`/calendar/${a._id}`}
                  className="schedule-row"
                >
                  <span>
                    {formatDate(a.startsAt)}
                    <small>{time(a.startsAt)}</small>
                  </span>
                  <div>
                    <strong>{nameOf(a.customer)}</strong>
                    <small>
                      {str(a.service)} · {nameOf(a.employee)}
                    </small>
                  </div>
                  <Badge value={a.status} />
                </Link>
              ))}
            </FitList>
            {!appointments.length && <Empty />}
          </Panel>
        ) : (
          <div className="calendar-grid fit-grow">
            <div className="calendar-hours">
              <div />
              {Array.from({ length: 11 }, (_, i) => (
                <span key={i}>{String(i + 8).padStart(2, "0")}:00</span>
              ))}
            </div>
            {days.map((day) => (
              <div className="calendar-day" key={+day}>
                <header>
                  {day.toLocaleDateString("en", {
                    weekday: "short",
                    day: "numeric",
                  })}
                </header>
                <div className="calendar-day-body">
                  {Array.from({ length: 11 }, (_, i) => (
                    <div className="hour-line" key={i} />
                  ))}
                  {appointments
                    .filter(
                      (a) =>
                        new Date(str(a.startsAt)).toDateString() ===
                        day.toDateString(),
                    )
                    .map((a, i) => {
                      const date = new Date(str(a.startsAt)),
                        hour = date.getHours() + date.getMinutes() / 60;
                      return (
                        <Link
                          className={`calendar-event event-${i % 5}`}
                          key={a._id}
                          href={`/calendar/${a._id}`}
                          style={{
                            top: `${Math.max(0, hour - 8) * 64}px`,
                            minHeight: "46px",
                            height: `${Math.max(42, ((+new Date(str(a.endsAt)) - +date) / 3600000) * 64)}px`,
                          }}
                        >
                          <small>
                            {time(a.startsAt)}–{time(a.endsAt)}
                          </small>
                          <strong>{nameOf(a.customer)}</strong>
                          <small>{str(a.service)}</small>
                        </Link>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }
  function TaskList() {
    const view = tasks.filter((t) =>
      taskTab === "completed"
        ? t.status === "completed"
        : t.status !== "completed" &&
          (taskTab === "shared"
            ? t.sharedDesk
            : t.assignee_id === ctx?.operator._id),
    );
    return (
      <>
        <Stats
          items={[
            [
              "Open tasks",
              tasks.filter((t) => t.status === "open").length,
              "Shared",
            ],
            [
              "In progress",
              tasks.filter((t) => t.status === "in_progress").length,
              "Active",
            ],
            [
              "Blocked",
              tasks.filter((t) => t.status === "blocked").length,
              "Needs review",
            ],
            [
              "Completed",
              tasks.filter((t) => t.status === "completed").length,
              "Completed",
            ],
          ]}
        />
        <TopbarActions className="toolbar">
          <div className="segmented">
            {[
              ["shared", "Front Desk"],
              ["assigned", "Assigned to me"],
              ["completed", "Completed"],
            ].map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTaskTab(k)}
                className={taskTab === k ? "selected" : ""}
              >
                {label}
              </button>
            ))}
          </div>
        </TopbarActions>
        <div className="overview-grid fit-grow fd-task-grid">
          <Panel
            title={
              taskTab === "shared"
                ? "Shared location work"
                : taskTab === "assigned"
                  ? "My operational tasks"
                  : "Completed work"
            }
          >
            <FitList className="fd-rows" noun="tasks" cacheKey="task-list">
              {view.map((t) => (
                <div className="task-row" key={t._id}>
                  <span className="task-circle" />
                  <Link href={`/tasks/${t._id}`}>
                    <strong>{str(t.title)}</strong>
                    <small>
                      {formatDate(t.dueAt)} · {str(t.source)}
                    </small>
                  </Link>
                  <Badge value={t.status} />
                  {t.sharedDesk === true && !t.claimedBy && (
                    <button
                      onClick={() =>
                        confirm("Claim shared task?", str(t.title), () =>
                          deskWrite(
                            `/tasks/${t._id}/action`,
                            { action: "claim", revision: t.__v },
                            org,
                          ),
                        )
                      }
                    >
                      Claim
                    </button>
                  )}
                </div>
              ))}
            </FitList>
            {!view.length && <Empty text="No tasks in this view" />}
          </Panel>
          <div>
            <Panel title="Current shift">
              <p>
                {ctx?.shift
                  ? `Started ${time(ctx.shift.startedAt)} · ${ctx.locations.find((l) => l._id === ctx.shift?.location_id)?.name || ""}`
                  : "Start your individual shift to begin reception work."}
              </p>
              <button
                onClick={() => setModal(ctx?.shift ? "handover" : "shift")}
              >
                {ctx?.shift ? "Prepare handover" : "Start shift"}
              </button>
            </Panel>
            <Panel title="Assignment sources">
              <div className="plain-row">
                Business Owner <ChevronRight size={14} />
              </div>
              <div className="plain-row">
                Front Desk <ChevronRight size={14} />
              </div>
              <div className="plain-row">
                Workflows <ChevronRight size={14} />
              </div>
            </Panel>
          </div>
        </div>
      </>
    );
  }
  function Detail() {
    if (!row)
      return (
        <Empty
          text="Record unavailable"
          detail="This record may have changed or be outside your current access. Refresh the list to continue."
        />
      );
    const appointment = section === "calendar",
      task = section === "tasks",
      invoice = section === "invoices",
      document = section === "documents",
      workflow = section === "workflows";
    const label =
      str(row.name || row.title || row.invoiceNo || row.vendor) ||
      (appointment ? nameOf(row.customer) : "Record details");
    const doState = (state: string) =>
      confirm(
        "Confirm appointment change",
        `${label}\nNew status: ${state}\nPayment and customer notification state remain separate.`,
        () =>
          deskWrite(
            `/appointments/${row._id}/state`,
            {
              status: state,
              revision: row.__v,
              confirm: true,
              reason: ["cancelled", "no_show"].includes(state)
                ? "Front Desk operator confirmed after review"
                : undefined,
            },
            org,
          ),
      );
    return (
      <>
        <PageHeading
          header={headerTitle}
          title={
            appointment
              ? "Appointment details"
              : task
                ? "Task details"
                : workflow
                  ? "Process details"
                  : section === "customers"
                    ? "Customer record"
                    : `${section[0].toUpperCase()}${section.slice(1).replace(/s$/, "")} details`
          }
          description={`${formatDate(row.createdAt)} · Updated ${formatDate(row.updatedAt)}`}
          back={{ href: "/" + section, label: title }}
          actions={
            <>
              <Badge value={row.status} />
              {(["customers", "documents"].includes(section) ||
                (appointment &&
                  allowed("calendar.write") &&
                  ["upcoming", "rescheduled"].includes(str(row.status)))) && (
                <Link className="button" href={`/${section}/${row._id}/edit`}>
                  {appointment
                    ? "Reschedule"
                    : `Edit ${section.replace(/s$/, "")}`}
                </Link>
              )}
              {document && (
                <button onClick={() => exportDocument(row)}>
                  <Download size={13} /> Download
                </button>
              )}
              {invoice && <button onClick={() => window.print()}>Print</button>}
            </>
          }
        />
        <Panel>
          <div className="record-summary">
            <div>
              <h2>{label}</h2>
              <p>
                {appointment
                  ? `${str(row.service)} · ${time(row.startsAt)}–${time(row.endsAt)}`
                  : str(
                      row.description ||
                        (row.input as Record<string, unknown>)?.subject ||
                        row.email ||
                        row.expense_code,
                    )}
              </p>
              <small>{row._id}</small>
            </div>
            <div>
              <p>Current operator · {ctx?.operator.name}</p>
              <small>
                {ctx?.name} ·{" "}
                {
                  ctx?.locations.find(
                    (l) => l._id === (row.location_id || row.location),
                  )?.name
                }
              </small>
            </div>
          </div>
        </Panel>
        <div className="detail-grid">
          <Panel
            title={
              appointment
                ? "Customer & booking"
                : invoice
                  ? "Invoice summary"
                  : "Record context"
            }
          >
            <dl>
              {(appointment
                ? [
                    ["Customer", nameOf(row.customer)],
                    ["Employee", nameOf(row.employee)],
                    ["Date", formatDate(row.startsAt)],
                    ["Service", str(row.service)],
                    ["Timezone", str(row.timezone)],
                  ]
                : invoice
                  ? [
                      ["Customer", str(row.customer_id)],
                      ["Issued", formatDate(row.issuedAt)],
                      ["Due date", formatDate(row.dueAt)],
                      ["Amount", money(row.total)],
                      ["Payment status", str(row.status)],
                    ]
                  : section === "customers"
                    ? [
                        ["Email", str(row.email)],
                        ["Phone", str(row.phone)],
                        [
                          "Preferred service",
                          str(
                            (row.preferences as Record<string, unknown>)
                              ?.service,
                          ),
                        ],
                        [
                          "Contact channel",
                          str(
                            (row.preferences as Record<string, unknown>)
                              ?.contactChannel,
                          ),
                        ],
                      ]
                    : [
                        ["Status", str(row.status)],
                        ["Due", formatDate(row.dueAt)],
                        [
                          "Source",
                          str(row.source || row.template_key || row.kind),
                        ],
                        [
                          "Amount",
                          section === "expenses" ? money(row.amount) : "—",
                        ],
                      ]
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel
            title={
              appointment
                ? "Front Desk actions"
                : task
                  ? "Task actions"
                  : invoice
                    ? "Invoice actions"
                    : "Next process steps"
            }
          >
            <p className="muted">
              Actions recheck your current permission and record state.
            </p>
            <div className="wrap-actions">
              {appointment && allowed("calendar.write") && (
                <>
                  {["upcoming", "rescheduled"].includes(str(row.status)) && (
                    <>
                      <button onClick={() => doState("started")}>
                        Check in
                      </button>
                      <button onClick={() => doState("no_show")}>
                        Mark no-show
                      </button>
                      <button onClick={() => doState("cancelled")}>
                        Cancel appointment
                      </button>
                    </>
                  )}
                  {row.status === "started" && (
                    <button onClick={() => doState("ongoing")}>
                      Start service
                    </button>
                  )}
                  {row.status === "ongoing" && (
                    <button onClick={() => doState("completed")}>
                      Complete service
                    </button>
                  )}
                </>
              )}
              {task && (
                <>
                  {row.assignee_id === ctx?.operator._id &&
                    !["completed", "cancelled"].includes(str(row.status)) && (
                      <button
                        onClick={() =>
                          confirm(
                            "Hand off to Front Desk?",
                            "This releases your task claim and preserves the current status and notes.",
                            () =>
                              deskWrite(
                                "/tasks/" + row._id + "/action",
                                { action: "handoff", revision: row.__v },
                                org,
                              ),
                          )
                        }
                      >
                        Hand off
                      </button>
                    )}
                  {row.sharedDesk === true && !row.claimedBy && (
                    <button
                      onClick={() =>
                        confirm("Claim task?", label, () =>
                          deskWrite(
                            `/tasks/${row._id}/action`,
                            { action: "claim", revision: row.__v },
                            org,
                          ),
                        )
                      }
                    >
                      Claim task
                    </button>
                  )}
                  {row.assignee_id === ctx?.operator._id &&
                    (row.status === "open"
                      ? ["in_progress"]
                      : row.status === "in_progress"
                        ? ["completed", "blocked", "deferred"]
                        : ["blocked", "deferred"].includes(str(row.status))
                          ? ["in_progress"]
                          : []
                    ).map((s) => (
                      <button
                        key={s}
                        onClick={() =>
                          confirm(
                            "Update task?",
                            s.replaceAll("_", " ") +
                              ". Linked source records remain independent.",
                            () =>
                              deskWrite(
                                `/tasks/${row._id}/action`,
                                { action: s, revision: row.__v },
                                org,
                              ),
                          )
                        }
                      >
                        {s.replaceAll("_", " ")}
                      </button>
                    ))}
                </>
              )}
              {workflow && (
                <>
                  <Link
                    className="button"
                    href={
                      /customer/i.test(str(row.name))
                        ? "/customers"
                        : /invoice/i.test(str(row.name))
                          ? "/invoices"
                          : /expense/i.test(str(row.name))
                            ? "/expenses"
                            : "/calendar"
                    }
                  >
                    Open source records
                  </Link>
                  <button onClick={() => setModal("workflow-complete")}>
                    Verify completion
                  </button>
                  <button onClick={() => setModal("note")}>Add note</button>
                  <button
                    onClick={() =>
                      confirm("Escalate for owner review?", label, () =>
                        deskWrite(
                          `/workflows/${row._id}/action`,
                          {
                            action: "request",
                            revision: row.__v,
                            note: "Front Desk requests owner review",
                          },
                          org,
                        ),
                      )
                    }
                  >
                    Create request
                  </button>
                  <button
                    onClick={() =>
                      confirm("Cancel process?", label, () =>
                        deskWrite(
                          `/workflows/${row._id}/action`,
                          { action: "cancel", revision: row.__v },
                          org,
                        ),
                      )
                    }
                  >
                    Cancel process
                  </button>
                </>
              )}
              {invoice && allowed("finances.write") && (
                <>
                  {row.status === "draft" && (
                    <button
                      onClick={() =>
                        confirm(
                          "Issue invoice?",
                          `${row.invoiceNo} · ${money(row.total)}`,
                          () =>
                            deskWrite(
                              `/invoices/${row._id}/issue`,
                              { confirm: true },
                              org,
                              "post",
                              "/business/finance",
                            ),
                        )
                      }
                    >
                      Issue invoice
                    </button>
                  )}
                  {["open", "overdue"].includes(str(row.status)) && (
                    <button onClick={() => setModal("cash")}>
                      Record cash payment
                    </button>
                  )}
                </>
              )}
              {section === "customers" && (
                <Link
                  href={"/calendar/new?customer=" + row._id}
                  className="button"
                >
                  New appointment
                </Link>
              )}
              {document && (
                <button onClick={() => exportDocument(row)}>
                  Download document
                </button>
              )}
              {section === "expenses" && (
                <>
                  <p>
                    Saved for Finance review. Approval and reimbursement belong
                    to Finance.
                  </p>
                  {(row.receipt as { asset_id?: string })?.asset_id && (
                    <button
                      onClick={() =>
                        void mutate(async () => {
                          const response = await api.get(
                            "/front-desk/receipts/" +
                              (row.receipt as { asset_id: string }).asset_id,
                            {
                              headers: { "X-Organization-Id": org },
                              responseType: "blob",
                            },
                          );
                          const url = URL.createObjectURL(response.data),
                            link = window.document.createElement("a");
                          link.href = url;
                          link.download = "receipt-" + row._id;
                          link.click();
                          URL.revokeObjectURL(url);
                        }, "Receipt downloaded")
                      }
                    >
                      Download receipt
                    </button>
                  )}
                </>
              )}
            </div>
          </Panel>
          {task && taskDetail && (
            <Panel title="Task checklist">
              {(
                (taskDetail.checklist || []) as {
                  _id: string;
                  title: string;
                  completed: boolean;
                }[]
              ).map((item) => (
                <label className="checkbox plain-row" key={item._id}>
                  <input
                    type="checkbox"
                    checked={item.completed}
                    disabled={
                      saving ||
                      row.assignee_id !== ctx?.operator._id ||
                      ["completed", "cancelled"].includes(str(row.status))
                    }
                    onChange={(e) =>
                      void mutate(() =>
                        deskWrite(
                          "/tasks/" + row._id + "/checklist",
                          {
                            itemId: item._id,
                            completed: e.target.checked,
                            revision: taskDetail.__v,
                          },
                          org,
                        ),
                      )
                    }
                  />
                  {item.title}
                </label>
              ))}
            </Panel>
          )}
          {section === "customers" && (
            <Panel title="Appointment history">
              {appointments.map((a) => (
                <Link
                  className="schedule-row"
                  href={"/calendar/" + a._id}
                  key={a._id}
                >
                  <span>{formatDate(a.startsAt)}</span>
                  <div>
                    <strong>{str(a.service)}</strong>
                    <small>{nameOf(a.employee)}</small>
                  </div>
                  <Badge value={a.status} />
                </Link>
              ))}
              {!appointments.length && <Empty text="No appointment history" />}
            </Panel>
          )}
          <Panel title={document ? "Document content" : "Notes"}>
            <p className="preserve">
              {document
                ? str((row.content as Record<string, unknown>)?.text)
                : str(
                    row.notes ||
                      row.note ||
                      row.bookingNotes ||
                      row.description,
                  ) || "No operational notes added."}
            </p>
            {(task || workflow) && (
              <button onClick={() => setModal("note")}>Add note</button>
            )}
          </Panel>
          <Panel title="Activity & ownership">
            <p>Created {formatDate(row.createdAt)}</p>
            <p>Updated {formatDate(row.updatedAt)}</p>
            <Badge value={row.status} />
            {(
              (row.history as {
                status?: string;
                action?: string;
                at: string;
              }[]) || []
            )
              .slice(-5)
              .map((h, i) => (
                <div className="plain-row" key={i}>
                  <span>{h.status || h.action}</span>
                  <small>{formatDate(h.at)}</small>
                </div>
              ))}
          </Panel>
        </div>
      </>
    );
  }
  function Inbox() {
    const email = section === "email";
    return (
      <>
        <TopbarActions>
          <div className="segmented">
            <Link href="/inbox" className={!email ? "selected" : ""}>
              Inbox
            </Link>
            <Link href="/email" className={email ? "selected" : ""}>
              Email
            </Link>
          </div>
          {email && (
            <Link className="button" href="/email/new">
              New email
            </Link>
          )}
          {!email && allowed("inbox.write") && (
            <button
              onClick={() => {
                setError("");
                setThreadForm(true);
              }}
            >
              New conversation
            </button>
          )}
        </TopbarActions>
        <div className="inbox-grid fit-grow">
          <Panel title={email ? "Reception mailbox" : "Conversations"}>
            <div className="search-field">
              <Search size={14} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search messages"
              />
            </div>
            <FitList
              className="fd-rows"
              noun="conversations"
              cacheKey={"inbox-" + section}
            >
              {filtered.map((r) => (
                <button
                  className={`thread-row ${thread?._id === r._id ? "selected" : ""}`}
                  onClick={() => (email ? setThread(r) : void openThread(r))}
                  key={r._id}
                >
                  <span className="record-avatar">
                    {email ? <Mail size={14} /> : <MessageSquare size={14} />}
                  </span>
                  <span>
                    <strong>
                      {str(r.name || r.subject) || "Reception conversation"}
                    </strong>
                    <small>
                      {str(r.lastMessageText || r.body).slice(0, 65)}
                    </small>
                  </span>
                </button>
              ))}
            </FitList>
            {!filtered.length && (
              <Empty
                text={email ? "No reception email" : "No shared conversations"}
                detail="Only explicitly shared reception communication appears here."
              />
            )}
          </Panel>
          <Panel className="conversation">
            {thread ? (
              <>
                <div className="conversation-heading">
                  <strong>
                    {str(thread.name || thread.subject) ||
                      "Reception conversation"}
                  </strong>
                  <small>
                    {email
                      ? str((thread.toEmails as string[])?.join(", "))
                      : "Shared Front Desk thread"}
                  </small>
                </div>
                <div className="message-list">
                  {email ? (
                    <>
                      <p className="preserve">{str(thread.body)}</p>
                      <Badge
                        value={
                          (thread.emailDelivery as Record<string, unknown>)
                            ?.status
                        }
                      />
                      {thread.isDraft === true && (
                        <p className="muted">
                          This is a draft. Delivery has not succeeded.
                        </p>
                      )}
                    </>
                  ) : (
                    messages.map((m) => (
                      <div
                        className={
                          "message " +
                          ((m.sender as Row)?._id === ctx?.operator._id
                            ? "own"
                            : "")
                        }
                        key={m._id}
                      >
                        <small>
                          {nameOf(m.sender)} · {time(m.createdAt)}
                        </small>
                        <p>{str(m.text)}</p>
                      </div>
                    ))
                  )}
                </div>
                {!email && (
                  <form
                    className="compose"
                    onSubmit={(e) => {
                      e.preventDefault();
                      confirm(
                        "Send to this shared conversation?",
                        `${str(thread.name) || "Reception thread"}\n\n${reply}`,
                        async () => {
                          await deskWrite(
                            `/threads/${thread._id}/messages`,
                            {
                              text: reply,
                              confirm: true,
                              operationId: operationId,
                            },
                            org,
                          );
                          setReply("");
                          setOperationId(crypto.randomUUID());
                          await openThread(thread);
                        },
                      );
                    }}
                  >
                    <input
                      placeholder="Type a message…"
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      required
                    />
                    <button className="primary" aria-label="Preview message">
                      <Send size={16} />
                    </button>
                  </form>
                )}
              </>
            ) : (
              <Empty
                text="Select a conversation"
                detail="Choose a shared reception thread to view its messages."
              />
            )}
          </Panel>
          <Panel title="Context & ownership">
            <p>
              {thread
                ? str(thread.name || thread.subject)
                : "No conversation selected"}
            </p>
            <p className="muted">
              Shared reception communication remains available across shifts.
              Private employee messages stay outside this station.
            </p>
            <div className="plain-row">
              <span>Current operator</span>
              <strong>{ctx?.operator.name}</strong>
            </div>
          </Panel>
        </div>
      </>
    );
  }
  function Kora() {
    return (
      <div className={`kora ${chat.length ? "has-chat" : ""}`}>
        {!chat.length ? (
          <div className="kora-welcome">
            <h2>Kora Assistant</h2>
            <p>Your AI companion for focused reception work.</p>
            <div className="kora-orb">
              <span>•‿•</span>
            </div>
            <h3>How can I help at the Front Desk?</h3>
            <small>
              Live, permission-scoped operational summaries from Calendar and
              Tasks.
            </small>
          </div>
        ) : (
          <div className="kora-messages">
            {chat.map((m, i) => (
              <div className={"kora-message " + m.role} key={i}>
                <small>
                  {m.role === "user" ? "You" : "Kora · live source summary"}
                </small>
                <p className="preserve">{m.content}</p>
                {m.role === "kora" && (
                  <div className="actions">
                    <Link href="/calendar">Calendar ↗</Link>
                    <Link href="/tasks">Tasks ↗</Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <form
          className="compose kora-compose"
          onSubmit={(e) => {
            e.preventDefault();
            const content = reply;
            setSaving(true);
            setError("");
            deskWrite("/kora", { message: content }, org)
              .then((result) => {
                setChat((c) => [
                  ...c,
                  { role: "user", content },
                  { role: "kora", content: result.content },
                ]);
                setReply("");
              })
              .catch((e) => setError(errorMessage(e)))
              .finally(() => setSaving(false));
          }}
        >
          <Sparkles size={17} />
          <input
            placeholder="Ask Kora anything…"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            required
            maxLength={2000}
          />
          <button
            className="primary"
            disabled={saving || !org || !ctx}
            aria-label="Ask Kora"
          >
            <Send size={16} />
          </button>
        </form>
        <div className="suggestions">
          {[
            "Summarize my shift",
            "Show upcoming appointments",
            "Find open reception tasks",
          ].map((q) => (
            <button onClick={() => setReply(q)} key={q}>
              {q}
            </button>
          ))}
        </div>
        <p className="kora-disclaimer">
          Review source records before acting. Kora does not send messages,
          change bookings or approve payments.
        </p>
      </div>
    );
  }
  function SettingsPage() {
    return (
      <>
        <div className="detail-grid">
          <Panel title="Profile & account">
            <h3>{ctx?.operator.name}</h3>
            <p>{ctx?.operator.email}</p>
            <Badge value={ctx?.role} />
            <p>Identity and membership are managed by your business owner.</p>
          </Panel>
          <Panel title="Notifications">
            <p>
              Shared task assignments and operational exceptions appear in the
              notification bell.
            </p>
            <button onClick={() => setNotifications(true)}>
              View attention feed
            </button>
          </Panel>
          <Panel title="Language & appearance">
            <dl>
              <div>
                <dt>Language</dt>
                <dd>English</dd>
              </div>
              <div>
                <dt>Theme</dt>
                <dd>Dark</dd>
              </div>
              <div>
                <dt>Timezone</dt>
                <dd>{Intl.DateTimeFormat().resolvedOptions().timeZone}</dd>
              </div>
            </dl>
          </Panel>
          <Panel title="Password & security">
            <p>Manage your password and individual station session.</p>
            <div className="wrap-actions">
              <Link className="button" href="/forgot-password">
                Change password
              </Link>
              <button onClick={() => setModal("lock")}>Lock station</button>
              <button
                onClick={() => setModal(ctx?.shift ? "handover" : "signout")}
              >
                Sign out
              </button>
            </div>
          </Panel>
        </div>
        <Panel title="Workspace access">
          <div className="record-summary">
            <div>
              <p>Role · {ctx?.role}</p>
              <small>
                Your current capabilities are granted by the organization owner.
              </small>
            </div>
            <button onClick={() => setModal("permissions")}>
              View permissions
            </button>
          </div>
        </Panel>
      </>
    );
  }
  return (
    <div className="desk-shell">
      <aside className={"sidebar " + (mobile ? "mobile-open" : "")}>
        <Link className="brand" href="/">
          <span className="brand-mark">N</span>
          <span>N O V Y A</span>
        </Link>
        <nav>
          {nav.map(([label, href, Icon]) => (
            <Link
              key={label}
              href={"/" + href}
              className={
                section === (href || "overview") ||
                (href === "office" &&
                  ["documents", "invoices", "expenses"].includes(section)) ||
                (href === "inbox" && section === "email")
                  ? "active"
                  : ""
              }
            >
              <Icon size={16} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <Link
          className={
            "settings-link " + (section === "settings" ? "active" : "")
          }
          href="/settings"
        >
          <Settings size={16} />
          Settings
        </Link>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-title">
            <button
              className="mobile-menu icon-button"
              aria-label="Open navigation"
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={18} />
            </button>
            <span id="fd-back-slot" className="fd-back-slot" />
            <strong className="fd-header-title">{headerTitle}</strong>
            <span id="fd-crumb-slot" className="fd-crumb-slot" />
          </div>
          <div className="topbar-actions">
            <div id="fd-topbar-actions" className="fd-topbar-actions" />
            <button
              className="plus-button"
              aria-label="Universal create"
              onClick={() => setPlus(!plus)}
            >
              <Plus size={19} />
            </button>
            <button
              className="icon-button"
              aria-label="Search workspace"
              onClick={() => setModal("search")}
            >
              <Search size={16} />
            </button>
            <button
              className="icon-button"
              aria-label="Notifications"
              onClick={() => setNotifications(!notifications)}
            >
              <Bell size={16} />
              {tasks.some((t) => t.status === "blocked") && <i />}
            </button>
            <button
              className="profile-button"
              onClick={() => setProfile(!profile)}
            >
              <span className="user-avatar">
                {ctx?.operator.name?.[0] || session?.user.name?.[0] || "U"}
              </span>
              {ctx?.operator.name?.split(" ")[0] || session?.user.name}
              <ChevronDown size={12} />
            </button>
          </div>
          {plus && (
            <div className="dropdown plus-dropdown">
              <Link href="/kora">
                <Sparkles size={15} />
                Ask Kora
              </Link>
              {[
                ["calendar", "New appointment", "calendar.write"],
                ["customers", "New customer", "customers.write"],
                ["tasks", "New task", "desk.operate"],
                ["documents", "New document", "office.write"],
                ["invoices", "Create invoice", "finances.write"],
                ["expenses", "Capture expense", "finances.write"],
              ]
                .filter(([, , permission]) => allowed(permission))
                .map(([href, label]) => (
                  <Link href={"/" + href + "/new"} key={href}>
                    {label}
                  </Link>
                ))}
            </div>
          )}
          {profile && (
            <div className="dropdown profile-dropdown">
              <strong>{ctx?.operator.name}</strong>
              <small>{ctx?.operator.email}</small>
              <Link href="/settings">Profile & account</Link>
              <button
                onClick={() => {
                  setModal("lock");
                  setProfile(false);
                }}
              >
                <LockKeyhole size={14} />
                Lock station
              </button>
              <button
                onClick={() => {
                  setModal(ctx?.shift ? "handover" : "signout");
                  setProfile(false);
                }}
              >
                <LogOut size={14} />
                Hand over & sign out
              </button>
            </div>
          )}
          {notifications && (
            <div className="dropdown notification-dropdown">
              <div className="panel-heading">
                <h3>Attention feed</h3>
                <button
                  aria-label="Close notifications"
                  onClick={() => setNotifications(false)}
                >
                  <X size={14} />
                </button>
              </div>
              {tasks
                .filter((t) => ["blocked", "open"].includes(str(t.status)))
                .slice(0, 6)
                .map((t) => (
                  <Link
                    href={`/tasks/${t._id}`}
                    key={t._id}
                    onClick={() => setNotifications(false)}
                  >
                    {str(t.title)}
                    <small>{str(t.status)}</small>
                  </Link>
                ))}
              {!tasks.length && (
                <p>
                  No attention items loaded. Open Tasks to review shared work.
                </p>
              )}
            </div>
          )}
        </header>
        <div className="context-bar">
          <span className="live-dot" />
          {ctx?.name || "Resolving workspace"}
          <span className="separator">/</span>
          <select
            aria-label="Organization"
            value={org}
            onChange={(e) => {
              setOrg(e.target.value);
              setChat([]);
            }}
            disabled={!!ctx?.shift}
          >
            {orgs.map((o) => (
              <option key={o._id} value={o._id}>
                {o.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Station location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            disabled={!!ctx?.shift}
          >
            {ctx?.locations.map((l) => (
              <option key={l._id} value={l._id}>
                {l.name}
              </option>
            ))}
          </select>
          <span className="context-state">
            {!ctx ? null : ctx.shift ? (
              <>
                <Clock size={12} /> Shift {str(ctx.shift.status)}
              </>
            ) : (
              <button onClick={() => setModal("shift")}>Start shift</button>
            )}
          </span>
        </div>
        <main className="main-content">
          {error && (
            <div className="alert error" role="alert">
              {error}
              <button onClick={() => void reload()}>Retry</button>
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                <X size={13} />
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success" role="status">
              {notice}
              <button
                aria-label="Dismiss message"
                onClick={() => setNotice("")}
              >
                <X size={13} />
              </button>
            </div>
          )}
          {busy ? (
            <div className="loading">
              <RefreshCw size={20} className="spin" />
              <p>Loading your reception workspace…</p>
            </div>
          ) : isNew || editing ? (
            FormPage()
          ) : detailId ? (
            Detail()
          ) : (
            <>
              <PageHeading
                header={headerTitle}
                title={section === "kora" ? "" : title}
                description={section !== "kora" && descriptions[section]}
                actions={
                  section === "workflows" ||
                  [
                    "customers",
                    "tasks",
                    "documents",
                    "invoices",
                    "expenses",
                  ].includes(section) ? (
                    <>
                      {section === "workflows" && (
                        <div className="segmented">
                          <button
                            className={
                              workflowTab === "templates" ? "selected" : ""
                            }
                            onClick={() => setWorkflowTab("templates")}
                          >
                            Workflow center
                          </button>
                          <button
                            className={workflowTab === "runs" ? "selected" : ""}
                            onClick={() => setWorkflowTab("runs")}
                          >
                            Active workflows
                          </button>
                        </div>
                      )}
                      {[
                        "customers",
                        "tasks",
                        "documents",
                        "invoices",
                        "expenses",
                      ].includes(section) && (
                        <Link className="button" href={`/${section}/new`}>
                          +{" "}
                          {section === "expenses"
                            ? "Capture expense"
                            : "New " + section.replace(/s$/, "")}
                        </Link>
                      )}
                    </>
                  ) : null
                }
              />
              {section === "overview" ? (
                Overview()
              ) : section === "calendar" ? (
                CalendarView()
              ) : section === "tasks" ? (
                TaskList()
              ) : ["inbox", "email"].includes(section) ? (
                Inbox()
              ) : section === "kora" ? (
                Kora()
              ) : section === "settings" ? (
                SettingsPage()
              ) : section === "workflows" && workflowTab === "templates" ? (
                <div className="workflow-center">
                  {[
                    ["Important", templates.slice(0, 3)],
                    ["Customers", templates.filter((t) => /customer/i.test(t))],
                    [
                      "Appointments",
                      templates.filter((t) => /appointment|no-show/i.test(t)),
                    ],
                    [
                      "Billing & documents",
                      templates.filter((t) =>
                        /invoice|payment|expense/i.test(t),
                      ),
                    ],
                  ].map(([group, values]) => (
                    <section key={str(group)}>
                      <h3 className="section-label">{str(group)}</h3>
                      <div className="workflow-cards">
                        {(values as string[]).map((t, i) => (
                          <Link
                            className="workflow-card"
                            key={t}
                            href={
                              "/workflows/new?template=" + encodeURIComponent(t)
                            }
                          >
                            <span className={"record-avatar avatar-" + (i % 5)}>
                              <Workflow size={16} />
                            </span>
                            <div>
                              <strong>{t}</strong>
                              <small>Guided reception workflow</small>
                            </div>
                            <ChevronRight size={14} />
                          </Link>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <>
                  {section === "office" && (
                    <>
                      <Stats
                        items={[
                          ["Documents", records.length, "Office"],
                          [
                            "Draft documents",
                            records.filter((r) => r.status === "draft").length,
                            "Draft",
                          ],
                          [
                            "Final documents",
                            records.filter((r) => r.status === "final").length,
                            "Final",
                          ],
                          ["Current shift", ctx?.shift ? 1 : 0, "Station"],
                        ]}
                      />
                      <div className="three-grid office-areas">
                        {[
                          [
                            "Documents",
                            "Files, contracts and customer forms.",
                            "documents",
                            FileText,
                          ],
                          [
                            "Invoices",
                            "Authorized operational customer invoices.",
                            "invoices",
                            Receipt,
                          ],
                          [
                            "Expenses",
                            "Reviewed receipt and expense drafts.",
                            "expenses",
                            Wallet,
                          ],
                        ].map(([label, desc, href, Icon]) => {
                          const I = Icon as typeof FileText;
                          return (
                            <Link
                              className="panel"
                              href={"/" + href}
                              key={str(href)}
                            >
                              <I size={19} />
                              <h3>{str(label)}</h3>
                              <p>{str(desc)}</p>
                              <small>Open overview →</small>
                            </Link>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <div className="toolbar">
                    <div className="search-field">
                      <Search size={14} />
                      <input
                        aria-label="Search records"
                        placeholder={`Search ${section}…`}
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                        }}
                      />
                    </div>
                    <select
                      aria-label="Filter status"
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value);
                      }}
                    >
                      <option value="">All status</option>
                      {Array.from(new Set(records.map((r) => str(r.status))))
                        .filter(Boolean)
                        .map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                    </select>
                    <select
                      aria-label="Sort records"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option value="updated">Sort: Updated</option>
                      <option value="name">Sort: Name</option>
                    </select>
                    <button
                      onClick={() => void reload()}
                      aria-label="Refresh records"
                    >
                      <RefreshCw size={14} />
                    </button>
                  </div>
                  {Table({})}
                </>
              )}
            </>
          )}
        </main>
      </div>
      {(modal || pending) && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close dialog"
              onClick={() => {
                setModal(null);
                setPending(null);
              }}
              disabled={saving}
            >
              <X size={18} />
            </button>
            <h2 id="dialog-title">
              {pending?.title ||
                {
                  shift: "Start your shift",
                  handover: "Prepare shift handover",
                  lock: "Lock station",
                  cash: "Record cash payment",
                  note: "Add operational note",
                  permissions: "Workspace permissions",
                  search: "Search workspace",
                  signout: "Sign out",
                  "workflow-complete": "Verify canonical outcome",
                }[modal || ""] ||
                "Review action"}
            </h2>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {pending ? (
              <>
                <p className="preserve confirmation">{pending.summary}</p>
                <div className="actions">
                  <button onClick={() => setPending(null)} disabled={saving}>
                    Back to editing
                  </button>
                  <button
                    className="primary"
                    onClick={() => void pending.run()}
                    disabled={saving}
                  >
                    {saving ? "Saving…" : "Confirm"}
                  </button>
                </div>
              </>
            ) : modal === "shift" ? (
              <>
                <p>
                  Every action is attributed to {ctx?.operator.name}. Choose the
                  station location to begin.
                </p>
                <select
                  aria-label="Shift location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                >
                  {ctx?.locations.map((l) => (
                    <option value={l._id} key={l._id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <button
                  className="primary full"
                  disabled={saving || !location}
                  onClick={() =>
                    void mutate(
                      () =>
                        deskWrite(
                          "/shifts",
                          { location_id: location, deviceId: stationId },
                          org,
                          "post",
                          "/business/desk",
                        ),
                      "Your shift has started",
                    )
                  }
                >
                  Start shift
                </button>
              </>
            ) : modal === "handover" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const note = new FormData(e.currentTarget).get("note");
                  if (!ctx?.shift) return;
                  if (ctx.shift.status === "prepared") {
                    confirm(
                      "Close shift and sign out?",
                      "Shared work remains in its canonical records. Personal drafts will be discarded.",
                      async () => {
                        await deskWrite(
                          "/shifts/" + ctx.shift!._id + "/close",
                          { confirm: true },
                          org,
                          "post",
                          "/business/desk",
                        );
                        await signOut({ callbackUrl: "/login" });
                      },
                    );
                  } else {
                    setSaving(true);
                    deskWrite(
                      "/shifts/" + ctx.shift._id + "/prepare",
                      { note },
                      org,
                      "post",
                      "/business/desk",
                    )
                      .then(async () => {
                        await reload();
                        setNotice(
                          "Handover prepared. Review and confirm the disposition below.",
                        );
                      })
                      .catch((e) => setError(errorMessage(e)))
                      .finally(() => setSaving(false));
                  }
                }}
              >
                <p>
                  Review unsent messages, customer edits, payments and shared
                  work before signing out. Personal drafts close with your
                  session.
                </p>
                {tasks
                  .filter(
                    (t) => !["completed", "cancelled"].includes(str(t.status)),
                  )
                  .slice(0, 5)
                  .map((t) => (
                    <div className="plain-row" key={t._id}>
                      <span>{str(t.title)}</span>
                      <Badge value={t.status} />
                    </div>
                  ))}
                <Field label="Handover notes" name="note" type="textarea" />
                {ctx?.shift?.status === "prepared" ? (
                  <>
                    <label className="checkbox">
                      <input type="checkbox" required />I have reviewed open
                      work, drafts and payment attempts.
                    </label>
                    <button
                      type="submit"
                      className="primary full"
                      disabled={saving}
                    >
                      Close shift & sign out
                    </button>
                  </>
                ) : (
                  <button
                    className="primary full"
                    disabled={saving || !ctx?.shift}
                  >
                    Prepare handover
                  </button>
                )}
              </form>
            ) : modal === "lock" ? (
              <>
                <p>
                  Lock reception content while keeping your shift open.
                  Unlocking requires signing in again.
                </p>
                <button
                  className="primary full"
                  onClick={() =>
                    void mutate(async () => {
                      if (ctx?.shift)
                        await deskWrite(
                          `/shifts/${ctx.shift._id}/lock`,
                          {},
                          org,
                          "post",
                          "/business/desk",
                        );
                      setLocked(true);
                    }, "Station locked")
                  }
                >
                  Lock station
                </button>
              </>
            ) : modal === "cash" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const b = Object.fromEntries(
                    new FormData(e.currentTarget).entries(),
                  );
                  if (!row) return;
                  confirm(
                    "Confirm audited cash collection?",
                    `${row.invoiceNo}\nAmount: ${money(row.total)}\nReceipt: ${b.receiptNo}\nConfirm physical cash was received.`,
                    () =>
                      deskWrite(
                        `/invoices/${row._id}/cash`,
                        {
                          amount: Number(row.total),
                          receiptNo: b.receiptNo,
                          operationId: operationId,
                          confirm: true,
                        },
                        org,
                        "post",
                        "/business/finance",
                      ),
                  );
                }}
              >
                <p>
                  {money(row?.total)} · {str(row?.invoiceNo)}
                </p>
                <Field label="Cash receipt number" name="receiptNo" required />
                <button className="primary full">
                  Review payment evidence
                </button>
              </form>
            ) : modal === "note" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const note = new FormData(e.currentTarget).get("note");
                  void mutate(() =>
                    deskWrite(
                      `/${section}/${row?._id}/action`,
                      { action: "note", note, revision: row?.__v },
                      org,
                    ),
                  );
                }}
              >
                <Field
                  label="Operational note"
                  name="note"
                  type="textarea"
                  required
                />
                <button className="primary full" disabled={saving}>
                  Save note
                </button>
              </form>
            ) : modal === "workflow-complete" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const resultId = new FormData(e.currentTarget).get(
                    "resultId",
                  );
                  void mutate(
                    () =>
                      deskWrite(
                        "/workflows/" + row?._id + "/action",
                        { action: "complete", resultId, revision: row?.__v },
                        org,
                      ),
                    "Source outcome verified and process completed",
                  );
                }}
              >
                <p>
                  Complete the operation in its owning record first. Enter that
                  record ID; the server verifies its location, permission and
                  returned state.
                </p>
                <Field label="Canonical record ID" name="resultId" required />
                <button className="primary full" disabled={saving}>
                  Verify & complete
                </button>
              </form>
            ) : modal === "permissions" ? (
              <>
                <p>
                  {ctx?.name} · {ctx?.role}
                </p>
                <div className="permission-list">
                  {ctx?.permissions.map((p) => (
                    <span className="badge blue" key={p}>
                      {p}
                    </span>
                  ))}
                </div>
                <p>
                  Only your organization owner can change these capabilities.
                </p>
              </>
            ) : modal === "search" ? (
              <>
                <div className="search-field">
                  <Search size={15} />
                  <input
                    autoFocus
                    aria-label="Find workspace destination"
                    placeholder="Find a destination…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                {nav
                  .filter(([label]) =>
                    label.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map(([label, href, Icon]) => (
                    <Link
                      className="search-result"
                      key={href}
                      href={"/" + href}
                      onClick={() => setModal(null)}
                    >
                      <Icon size={16} />
                      {label}
                      <ChevronRight size={14} />
                    </Link>
                  ))}
              </>
            ) : (
              <>
                <p>Your session and any unsaved personal drafts will close.</p>
                <button
                  className="primary full"
                  onClick={() => void signOut({ callbackUrl: "/login" })}
                >
                  Sign out
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {locked && (
        <div className="lock-screen">
          <div className="auth-brand">
            <span className="brand-mark">N</span>N O V Y A
          </div>
          <LockKeyhole size={32} />
          <h1>Station locked</h1>
          <p>Sign in again to verify your identity and continue your shift.</p>
          <div className="actions">
            <button
              className="primary"
              onClick={() =>
                void mutate(async () => {
                  if (ctx?.shift)
                    await deskWrite(
                      "/shifts/" + ctx.shift._id + "/unlock",
                      {},
                      org,
                      "post",
                      "/business/desk",
                    );
                  setLocked(false);
                }, "Station unlocked")
              }
            >
              Unlock with verified session
            </button>
            <button onClick={() => void signOut({ callbackUrl: "/login" })}>
              Sign in again
            </button>
          </div>
        </div>
      )}
      {threadForm && (
        <div className="modal-backdrop">
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="thread-title"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const participantIds = data.getAll("participant").map(String);
              void mutate(async () => {
                const created = await deskWrite(
                  "/threads",
                  { name: data.get("name"), participantIds },
                  org,
                );
                setThreadForm(false);
                setThread(created);
                setMessages([]);
              }, "Shared conversation started");
            }}
          >
            <h2 id="thread-title">New shared conversation</h2>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <p className="muted">
              A shared reception thread stays available to every Front Desk
              operator across shifts. Chosen colleagues see it in their own
              chat.
            </p>
            <Field label="Conversation name" name="name" required />
            <div className="permission-list">
              {(ctx?.staff || [])
                .filter((s) => s._id !== ctx?.operator._id)
                .map((s) => (
                  <label className="checkbox" key={s._id}>
                    <input type="checkbox" name="participant" value={s._id} />
                    {s.name}
                  </label>
                ))}
            </div>
            <div className="actions">
              <button
                type="button"
                onClick={() => setThreadForm(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button className="primary" disabled={saving}>
                Start conversation
              </button>
            </div>
          </form>
        </div>
      )}
      {reauth && (
        <div className="modal-backdrop" style={{ zIndex: 130 }}>
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reauth-title"
            onSubmit={(e) => void confirmIdentity(e)}
          >
            <h2 id="reauth-title">Confirm it&apos;s you</h2>
            <p>
              This action needs a sign-in from the last 10 minutes. Enter the
              password for {ctx?.operator.email || session?.user.email}. Your
              page and inputs stay as they are.
            </p>
            {reauthError && (
              <p className="error" role="alert">
                {reauthError}
              </p>
            )}
            <Field label="Password" name="password" type="password" required />
            <div className="actions">
              <button
                type="button"
                onClick={() => setReauth(null)}
                disabled={saving}
              >
                Cancel
              </button>
              <button className="primary" disabled={saving}>
                {saving ? "Checking…" : "Confirm and continue"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
