import type { NavigationEntry } from "../types";

export interface NavigationStack {
  entries: NavigationEntry[];
  index: number;
}

const MAX_HISTORY_SIZE = 50;

export function areNavEntriesEqual(
  a: NavigationEntry,
  b: NavigationEntry
): boolean {
  return (
    a.tab === b.tab &&
    a.month === b.month &&
    a.cardFilter === b.cardFilter &&
    a.ownerFilter === b.ownerFilter &&
    a.projectFilter === b.projectFilter &&
    a.search === b.search
  );
}

export function createNavStack(initial: NavigationEntry): NavigationStack {
  return {
    entries: [{ ...initial }],
    index: 0,
  };
}

export function getCurrentNavEntry(stack: NavigationStack): NavigationEntry {
  const entry = stack.entries[stack.index] ?? stack.entries[0];
  if (!entry) {
    throw new Error("NavigationStack cannot be empty");
  }
  return entry;
}

export function canGoBack(stack: NavigationStack): boolean {
  return stack.index > 0;
}

export function canGoForward(stack: NavigationStack): boolean {
  return stack.index < stack.entries.length - 1;
}

export function pushNavEntry(
  stack: NavigationStack,
  next: NavigationEntry
): NavigationStack {
  const current = getCurrentNavEntry(stack);
  if (areNavEntriesEqual(current, next)) return stack;

  const sliced = stack.entries.slice(0, stack.index + 1);
  sliced.push({ ...next });
  const trimmed =
    sliced.length > MAX_HISTORY_SIZE
      ? sliced.slice(sliced.length - MAX_HISTORY_SIZE)
      : sliced;

  return {
    entries: trimmed,
    index: trimmed.length - 1,
  };
}

export function replaceCurrentNavEntry(
  stack: NavigationStack,
  patch: Partial<NavigationEntry>
): NavigationStack {
  const current = getCurrentNavEntry(stack);
  const updated: NavigationEntry = { ...current, ...patch };
  if (areNavEntriesEqual(current, updated)) return stack;

  const entries = [...stack.entries];
  entries[stack.index] = updated;
  return {
    entries,
    index: stack.index,
  };
}

export function goBack(stack: NavigationStack): NavigationStack {
  if (!canGoBack(stack)) return stack;
  return {
    entries: stack.entries,
    index: stack.index - 1,
  };
}

export function goForward(stack: NavigationStack): NavigationStack {
  if (!canGoForward(stack)) return stack;
  return {
    entries: stack.entries,
    index: stack.index + 1,
  };
}
