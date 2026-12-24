"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

/**
 * Picks how many records a paginated list should request so the list fits the
 * screen without page scroll. After each render it measures the free space (or
 * overflow) of the nearest scroll container and the height of one row, then
 * adds or removes whole rows. Works for tables (one item per row) and card
 * grids (several items per row).
 *
 * On small screens it keeps a fixed `fallback` limit and normal scrolling.
 */
export type FitLimitOptions = {
  /** Limit used on mobile/short screens and before the first measurement. */
  fallback?: number;
  min?: number;
  max?: number;
  /** Elements that count as one record inside the ref element. */
  itemSelector?: string;
  /** Set false while data is loading or still the previous page's data. */
  ready?: boolean;
  /** Current page; when the limit changes the page is moved so the first visible record stays visible. */
  page?: number;
  setPage?: (page: number) => void;
  /** Remember the fitted limit across navigations under this key. */
  cacheKey?: string;
};

const FIT_MIN_WIDTH = 1024;
const FIT_MIN_HEIGHT = 600;
const remembered = new Map<string, number>();
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function fitModeActive() {
  return (
    typeof window !== "undefined" &&
    window.innerWidth >= FIT_MIN_WIDTH &&
    window.innerHeight >= FIT_MIN_HEIGHT
  );
}

/**
 * The box the list has to fit in: the nearest ancestor that scrolls vertically and whose height is set by the
 * layout rather than by its content (it overflows or has room to spare), e.g. a fitted panel column. Wrappers
 * that only scroll sideways (table wraps) are as tall as their content, so they are skipped. A tall clipping or
 * scrolling ancestor (the page content area) is the fallback.
 */
function scrollContainer(from: HTMLElement): HTMLElement | null {
  // The list wrapper itself may be the scrolling box (e.g. a grid with its own scroll area).
  let node: HTMLElement | null = from;
  const minHeight = window.innerHeight * 0.4;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY)) {
      const constrained =
        Math.abs(node.scrollHeight - node.clientHeight) > 1 ||
        node.clientHeight > contentHeight(node) + 1;
      if (constrained && node.clientHeight >= 120) return node;
    } else if (style.overflowY === "hidden" && node.clientHeight >= minHeight)
      return node;
    node = node.parentElement;
  }
  return null;
}

/** Height used by a container's in-flow children (to tell a layout-sized box from a content-sized one). */
function contentHeight(container: HTMLElement): number {
  const box = container.getBoundingClientRect();
  let bottom = box.top;
  for (const child of Array.from(container.children) as HTMLElement[]) {
    const position = getComputedStyle(child).position;
    if (position === "absolute" || position === "fixed") continue;
    bottom = Math.max(bottom, child.getBoundingClientRect().bottom);
  }
  return bottom - box.top;
}

/** Free space (positive) or overflow (negative) at the bottom of the scroll container, in px. */
function slack(container: HTMLElement | null): number {
  if (!container) {
    const body = document.body;
    let bottom = 0;
    for (const child of Array.from(body.children)) {
      const rect = child.getBoundingClientRect();
      if (rect.height) bottom = Math.max(bottom, rect.bottom + window.scrollY);
    }
    return window.innerHeight - bottom;
  }
  // When the container really overflows, the browser's own numbers are the most reliable.
  if (container.scrollHeight > container.clientHeight + 1)
    return container.clientHeight - container.scrollHeight;
  const box = container.getBoundingClientRect();
  const style = getComputedStyle(container);
  let bottom =
    box.top - container.scrollTop + parseFloat(style.paddingTop || "0");
  for (const child of Array.from(container.children) as HTMLElement[]) {
    const rect = child.getBoundingClientRect();
    if (!rect.height && !rect.width) continue;
    const position = getComputedStyle(child).position;
    if (position === "absolute" || position === "fixed") continue;
    bottom = Math.max(
      bottom,
      rect.bottom + parseFloat(getComputedStyle(child).marginBottom || "0"),
    );
  }
  const contentHeight =
    bottom -
    (box.top - container.scrollTop) +
    parseFloat(style.paddingBottom || "0");
  return container.clientHeight - contentHeight;
}

/** Height of one row of items and how many items sit on one row. */
function rowGeometry(items: HTMLElement[], list?: HTMLElement) {
  const rects = items
    .map((item) => item.getBoundingClientRect())
    .filter((rect) => rect.height > 0);
  if (!rects.length) return null;
  const firstTop = rects[0].top;
  // A grid list may show fewer items than it has columns (e.g. one card left on the page): count its columns.
  let columns = 1;
  if (list && items[0]?.parentElement === list) {
    const style = getComputedStyle(list);
    if (style.display === "grid" || style.display === "inline-grid")
      columns =
        style.gridTemplateColumns.split(" ").filter(Boolean).length || 1;
  }
  const perRow = Math.max(
    1,
    columns,
    rects.filter((rect) => Math.abs(rect.top - firstTop) < 2).length,
  );
  const nextRow = rects.find((rect) => rect.top - firstTop >= 2);
  // Average row height (rows can differ, e.g. a small day header above taller event rows): estimating from the
  // first row alone over- and under-shoots until the flip-flop guard stops the list at a bad size.
  const rowCount = Math.ceil(rects.length / perRow);
  const gap = nextRow ? Math.max(0, nextRow.top - rects[0].bottom) : 0;
  const span = Math.max(...rects.map((rect) => rect.bottom)) - firstTop + gap;
  const height = nextRow ? span / rowCount : rects[0].height;
  return height > 4
    ? { height, perRow, rows: Math.ceil(rects.length / perRow) }
    : null;
}

export function useFitLimit<T extends HTMLElement = HTMLElement>(
  ref: RefObject<T | null>,
  options: FitLimitOptions = {},
) {
  const {
    fallback = 10,
    min = 3,
    max = 100,
    itemSelector = "tbody > tr, [data-fit-item]",
    ready = true,
    page,
    setPage,
    cacheKey,
  } = options;
  const [limit, setLimitState] = useState(
    () => (cacheKey && remembered.get(cacheKey)) || fallback,
  );
  // Smallest item count seen to overflow at the current screen size: growing may never reach it again.
  const overflowAt = useRef(Infinity);
  const lastSize = useRef("");

  // Guard against layouts where the list's own size feeds back into the box it measures (it would flip-flop).
  const changes = useRef<number[]>([]);
  const setLimit = useCallback(
    (next: number) => {
      if (next === limit) return;
      const now = Date.now();
      changes.current = changes.current.filter((at) => now - at < 1000);
      if (changes.current.length >= 8) return;
      changes.current.push(now);
      if (page && setPage && page > 1)
        setPage(Math.floor(((page - 1) * limit) / next) + 1);
      if (cacheKey) remembered.set(cacheKey, next);
      setLimitState(next);
    },
    [cacheKey, limit, page, setPage],
  );

  const measure = useCallback(() => {
    const element = ref.current;
    if (!element || !ready) return;
    if (!fitModeActive()) {
      setLimit(fallback);
      return;
    }
    const container = scrollContainer(element);
    const size = `${window.innerWidth}x${window.innerHeight}x${container?.clientHeight ?? 0}`;
    if (size !== lastSize.current) {
      lastSize.current = size;
      overflowAt.current = Infinity;
    }
    const items = Array.from(
      element.querySelectorAll<HTMLElement>(itemSelector),
    );
    const geometry = rowGeometry(items, element);
    if (!geometry) return;
    // Shrink only on real overflow (> 1px, ignores rounding); grow only when a whole row plus a small margin fits.
    const free = slack(container);
    const deltaRows =
      free < -1
        ? -Math.ceil(-free / geometry.height)
        : Math.floor((free - 2) / geometry.height);
    if (deltaRows === 0) {
      // A part-filled last row in a grid: fill it.
      const full = geometry.rows * geometry.perRow;
      if (items.length === limit && full > limit && full < overflowAt.current)
        setLimit(Math.min(max, full));
      return;
    }
    // Nothing more to show on this page: stop growing.
    if (deltaRows > 0 && items.length < limit) return;
    if (deltaRows < 0)
      overflowAt.current = Math.min(overflowAt.current, items.length);
    const next = Math.min(
      max,
      Math.max(min, (geometry.rows + deltaRows) * geometry.perRow),
    );
    // Growing back to a size that already overflowed would only undo the shrink.
    if (deltaRows > 0 && next >= overflowAt.current) return;
    if (next !== limit) setLimit(next);
  }, [ref, ready, fallback, itemSelector, limit, max, min, setLimit]);

  // Measure right after every commit, before paint, so a wrong limit is never shown for long.
  useIsomorphicLayoutEffect(() => {
    measure();
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(measure, 120);
    };
    window.addEventListener("resize", onResize);
    // The box can also change size without a window resize (other content on the page loads, a filter row
    // wraps): measure again when the list's container or the list itself changes size.
    const element = ref.current;
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(onResize);
    if (element && observer) {
      observer.observe(element);
      const container = scrollContainer(element);
      if (container) observer.observe(container);
    }
    return () => {
      window.removeEventListener("resize", onResize);
      observer?.disconnect();
      clearTimeout(timer);
    };
  }, [measure, ref]);

  return limit;
}
