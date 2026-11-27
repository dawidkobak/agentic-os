import test from "node:test";
import assert from "node:assert/strict";
import { applicationMenuTemplate } from "../dist/main/app-menu.js";

test("only macOS gets an application menu; it carries the editing, window and quit keys", () => {
  assert.equal(applicationMenuTemplate("win32", true), null);
  assert.equal(applicationMenuTemplate("linux", false), null);
  const roles = (packaged) =>
    applicationMenuTemplate("darwin", packaged).map((item) => item.role);
  assert.deepEqual(roles(true), ["appMenu", "editMenu", "windowMenu"]);
  // Reload and developer tools only for builds run from source.
  assert.deepEqual(roles(false), ["appMenu", "editMenu", "viewMenu", "windowMenu"]);
});
