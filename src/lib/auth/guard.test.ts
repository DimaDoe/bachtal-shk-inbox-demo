import { expect, test } from "vitest";
import { inboxRedirectForSession } from "./guard";

test("ohne Sitzung wird der Besuch der Inbox zum Login geschickt", () => {
  expect(inboxRedirectForSession(false)).toBe("/login");
});

test("mit Sitzung bleibt die Inbox erreichbar", () => {
  expect(inboxRedirectForSession(true)).toBeNull();
});
