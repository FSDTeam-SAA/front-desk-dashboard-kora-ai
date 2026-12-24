import api from "./axios";
export type Row = { _id: string; __v?: number; [key: string]: unknown };
export type Location = { _id: string; name: string };
export type Context = {
  incomingHandover?: Row | null;
  orgId: string;
  name: string;
  role: string;
  permissions: string[];
  locations: Location[];
  staff: { _id: string; name: string }[];
  services: { _id: string; name: string; price: number; duration: number }[];
  shift: Row | null;
  operator: { _id: string; name: string; email: string };
};
export const nameOf = (v: unknown): string =>
  typeof v === "string"
    ? v
    : v && typeof v === "object" && "name" in v
      ? String(v.name)
      : "—";
export const str = (v: unknown) =>
  v == null ? "" : typeof v === "object" ? nameOf(v) : String(v);
export const formatDate = (v: unknown) =>
  v && !Number.isNaN(+new Date(String(v)))
    ? new Date(String(v)).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";
export const time = (v: unknown) =>
  v
    ? new Date(String(v)).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
export const money = (v: unknown) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(
    Number(v || 0),
  );
export function errorMessage(err: unknown) {
  const e = err as {
    response?: { status?: number; data?: { message?: string } };
    message?: string;
  };
  if (e.response?.status === 402)
    return "This feature is not included in the business's current plan. Ask the business owner to upgrade the subscription.";
  return (
    e.response?.data?.message ||
    e.message ||
    "The request failed. Your input is preserved."
  );
}
// Last answer of every GET, per organization and path, so a page can show it at once while the
// fresh answer loads. Kept in sessionStorage (this tab only) and cleared on the sign-in screen.
const CACHE_KEY = "kora-desk-cache";
const CACHE_MAX_AGE = 30 * 60 * 1000;
let deskCache: Record<string, { at: number; data: unknown }> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
function cacheStore() {
  if (deskCache) return deskCache;
  try {
    deskCache = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    deskCache = {};
  }
  return deskCache!;
}
function saveCache() {
  saveTimer = undefined;
  try {
    const text = JSON.stringify(deskCache || {});
    if (text.length < 3_000_000) sessionStorage.setItem(CACHE_KEY, text);
  } catch {
    /* quota: memory cache only */
  }
}
/** The last answer for this GET, or undefined when there is none (or it is older than 30 minutes). */
export function deskPeek<T>(path: string, org: string): T | undefined {
  if (typeof window === "undefined") return undefined;
  const hit = cacheStore()[org + " " + path];
  return hit && Date.now() - hit.at < CACHE_MAX_AGE
    ? (hit.data as T)
    : undefined;
}
export function clearDeskCache() {
  deskCache = {};
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    /* storage unavailable */
  }
}
export async function deskGet<T>(path: string, org: string): Promise<T> {
  const data = (
    await api.get(`/front-desk${path}`, {
      headers: { "X-Organization-Id": org },
    })
  ).data.data;
  if (typeof window !== "undefined") {
    cacheStore()[org + " " + path] = { at: Date.now(), data };
    if (!saveTimer) saveTimer = setTimeout(saveCache, 800);
  }
  return data;
}
export async function deskWrite(
  path: string,
  body: object,
  org: string,
  method: "post" | "patch" = "post",
  prefix = "/front-desk",
) {
  return (
    await api[method](prefix + path, body, {
      headers: { "X-Organization-Id": org },
    })
  ).data.data;
}
