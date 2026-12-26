import test from "node:test";
import assert from "node:assert/strict";
import {
  createNavStack,
  pushNavEntry,
  goBack,
  goForward,
  canGoBack,
  canGoForward,
  getCurrentNavEntry,
  replaceCurrentNavEntry,
} from "../src/data/navigation";
import {
  resolveInstitutionColor,
  pickContrastForeground,
} from "../src/data/themes";

function nav(tab, month = "2026-12", extra = {}) {
  return {
    tab,
    month,
    cardFilter: null,
    ownerFilter: null,
    projectFilter: null,
    search: "",
    ...extra,
  };
}

test("navigation stack supports Back/Forward history and truncates forward branch on new push", () => {
  let stack = createNavStack(nav("overview"));
  assert.equal(canGoBack(stack), false);
  assert.equal(canGoForward(stack), false);

  stack = pushNavEntry(stack, nav("expenses"));
  stack = pushNavEntry(stack, nav("projection", "2027-01"));
  assert.equal(canGoBack(stack), true);
  assert.equal(canGoForward(stack), false);
  assert.equal(getCurrentNavEntry(stack).tab, "projection");

  stack = goBack(stack);
  assert.equal(getCurrentNavEntry(stack).tab, "expenses");
  assert.equal(canGoForward(stack), true);

  stack = goForward(stack);
  assert.equal(getCurrentNavEntry(stack).tab, "projection");

  // Go back and push a different route -> clears forward stack
  stack = goBack(stack);
  stack = pushNavEntry(stack, nav("wish"));
  assert.equal(canGoForward(stack), false);
  assert.equal(getCurrentNavEntry(stack).tab, "wish");

  // Replace current entry without creating duplicate history step
  stack = replaceCurrentNavEntry(stack, { search: "monitor" });
  assert.equal(getCurrentNavEntry(stack).search, "monitor");
  assert.equal(stack.entries.length, 3);
});

test("institution themes resolve presets and pick WCAG foreground contrast", () => {
  assert.equal(resolveInstitutionColor("Nubank"), "#8A05BE");
  assert.equal(resolveInstitutionColor("Sicredi"), "#3FA110");
  assert.equal(resolveInstitutionColor("Custom", "#123456"), "#123456");
  assert.equal(pickContrastForeground("#8A05BE"), "#ffffff");
  assert.equal(pickContrastForeground("#EAB308"), "#0b1116");
});
