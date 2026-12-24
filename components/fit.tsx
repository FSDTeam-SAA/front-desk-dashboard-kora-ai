"use client";
import {
  Children,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useFitLimit } from "@/lib/use-fit-limit";

/* ── Top bar ──────────────────────────────────────────────────────────────
   On desktop (>= 1024px) the page title, back link and page actions live in the
   shell's top bar (#fd-back-slot, #fd-crumb-slot, #fd-topbar-actions). On
   smaller screens they render in the page as before. */
const TOPBAR_QUERY = "(min-width: 1024px)";
function subscribe(change: () => void) {
  const media = window.matchMedia(TOPBAR_QUERY);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}
function useTopbarSlot(id: string) {
  return useSyncExternalStore(
    subscribe,
    () =>
      window.matchMedia(TOPBAR_QUERY).matches
        ? document.getElementById(id)
        : null,
    () => null,
  );
}
const norm = (v: string) =>
  v
    .toLowerCase()
    .replace(/^front desk /, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The page heading. Desktop: the title becomes a crumb after the top bar's own title (unless it repeats it),
 * `back` a back link before it and `actions` sit on the right of the top bar. Otherwise the heading renders
 * in the page, with the back link under it.
 */
export function PageHeading({
  title,
  description,
  actions,
  back,
  header = "",
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: ReactNode };
  header?: string;
}) {
  const actionSlot = useTopbarSlot("fd-topbar-actions"),
    crumbSlot = useTopbarSlot("fd-crumb-slot"),
    backSlot = useTopbarSlot("fd-back-slot");
  if (actionSlot) {
    const text = typeof title === "string" ? title : "";
    return (
      <>
        {crumbSlot &&
          title &&
          !(text && norm(text) === norm(header)) &&
          createPortal(
            <>
              <ChevronRight size={13} className="fd-crumb-sep" />
              <span className="fd-crumb-title" title={text || undefined}>
                {title}
              </span>
            </>,
            crumbSlot,
          )}
        {backSlot &&
          back &&
          createPortal(
            <Link className="fd-back" href={back.href}>
              <ArrowLeft size={13} />
              Back
            </Link>,
            backSlot,
          )}
        {actions ? createPortal(actions, actionSlot) : null}
      </>
    );
  }
  return (
    <>
      <div className="page-heading">
        <div>
          {title ? <h1>{title}</h1> : null}
          {description ? <p>{description}</p> : null}
        </div>
        <div className="actions">{actions}</div>
      </div>
      {back && (
        <Link className="breadcrumb" href={back.href}>
          <ArrowLeft size={12} /> {back.label}
        </Link>
      )}
    </>
  );
}

/** Controls that belong to the page (tabs, create buttons): top bar on desktop, a toolbar row otherwise. */
export function TopbarActions({
  children,
  className = "toolbar",
}: {
  children: ReactNode;
  className?: string;
}) {
  const slot = useTopbarSlot("fd-topbar-actions");
  if (slot) return createPortal(children, slot);
  return <div className={className}>{children}</div>;
}

/* ── Fitted lists ─────────────────────────────────────────────────────────
   Shows as many items as fit the box the list sits in (see useFitLimit) and
   pages through the rest. Below 1024x600 it shows `fallback` items per page
   and the page scrolls. */
export function useFitSlice<T>(
  ref: React.RefObject<HTMLElement | null>,
  items: T[],
  options: {
    fallback?: number;
    itemSelector?: string;
    cacheKey?: string;
    min?: number;
  } = {},
) {
  const [page, setPage] = useState(1);
  const limit = useFitLimit(ref, {
    fallback: options.fallback ?? 10,
    min: options.min ?? 1,
    itemSelector: options.itemSelector,
    page,
    setPage,
    cacheKey: options.cacheKey,
  });
  const pages = Math.max(1, Math.ceil(items.length / limit));
  const current = Math.min(page, pages);
  return {
    visible: items.slice((current - 1) * limit, current * limit),
    page: current,
    pages,
    setPage,
    total: items.length,
    from: items.length ? (current - 1) * limit + 1 : 0,
    to: Math.min(current * limit, items.length),
  };
}

/** Previous / Next controls; renders nothing when everything fits on one page. */
export function FitPager({
  page,
  pages,
  setPage,
  total,
  noun = "items",
}: {
  page: number;
  pages: number;
  setPage: (page: number) => void;
  total: number;
  noun?: string;
}) {
  if (pages <= 1) return null;
  return (
    <div className="fd-pager" role="navigation" aria-label="Pagination">
      <span>
        Page {page} of {pages} · {total} {noun}
      </span>
      <div>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
          Previous
        </button>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => setPage(page + 1)}
          aria-label="Next page"
        >
          Next
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

/** Wraps a list of children (rows, cards) and shows only as many as fit, with a pager under them. */
export function FitList({
  children,
  className = "",
  noun = "items",
  fallback = 10,
  cacheKey,
}: {
  children: ReactNode;
  className?: string;
  noun?: string;
  fallback?: number;
  cacheKey?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const items = Children.toArray(children);
  const slice = useFitSlice(ref, items, {
    fallback,
    cacheKey,
    itemSelector: ":scope > *",
  });
  return (
    <>
      <div ref={ref} className={`${className} fit-list-box`}>
        {slice.visible}
      </div>
      <FitPager {...slice} noun={noun} />
    </>
  );
}

/** A table whose body rows page by themselves: as many rows as fit the box it sits in. */
export function FitTable({
  head,
  children,
  noun = "records",
  fallback = 8,
  cacheKey,
  empty,
}: {
  head: ReactNode;
  children: ReactNode;
  noun?: string;
  fallback?: number;
  cacheKey?: string;
  empty?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rows = Children.toArray(children);
  const slice = useFitSlice(ref, rows, { fallback, cacheKey, min: 3 });
  return (
    <>
      <div ref={ref} className="table-scroll fit-list-box">
        <table>
          <thead>{head}</thead>
          <tbody>{slice.visible}</tbody>
        </table>
        {!rows.length && empty}
      </div>
      <FitPager {...slice} noun={noun} />
    </>
  );
}
