// macOS checks of the app started the way the Dock starts it: launchd's
// minimal PATH and an isolated profile. Covers the application menu
// (editing/quit keys; developer tools only from source), PATH for child
// processes, a real login-shell terminal and Option+digit screen shortcuts.
// Source build by default; AGENTING_PACKAGED_EXE checks a packaged app, e.g.
// "release/mac-arm64/Agenting OS.app/Contents/MacOS/Agenting OS".
import { _electron as electron } from "playwright";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

if (process.platform !== "darwin") {
  console.log("qa:macos skipped: not macOS");
  process.exit(0);
}
const profile = mkdtempSync(join(tmpdir(), "agenting-macos-qa-"));
const shell = process.env.SHELL || "/bin/zsh";
const env = {
  HOME: homedir(),
  USER: process.env.USER ?? "",
  LOGNAME: process.env.LOGNAME ?? process.env.USER ?? "",
  SHELL: shell,
  TMPDIR: tmpdir(),
  LANG: process.env.LANG ?? "en_US.UTF-8",
  PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
  AGENTING_DATA_DIR: profile,
};
const packaged = process.env.AGENTING_PACKAGED_EXE;
const desktop = await electron.launch({
  ...(packaged
    ? { executablePath: resolve(packaged), args: [] }
    : { args: [resolve(".")] }),
  env,
  timeout: 30000,
});
try {
  const page = await desktop.firstWindow();
  await page.waitForFunction(() => document.title.includes("Agenting OS"));

  const main = await desktop.evaluate(({ Menu }) => ({
    path: process.env.PATH,
    menu: (Menu.getApplicationMenu()?.items ?? []).map((item) => ({
      role: item.role?.toLowerCase(),
      items: (item.submenu?.items ?? []).map((sub) => sub.role?.toLowerCase()),
    })),
  }));
  const menu = Object.fromEntries(main.menu.map((item) => [item.role, item.items]));
  assert.deepEqual(
    Object.keys(menu),
    packaged
      ? ["appmenu", "editmenu", "windowmenu"]
      : ["appmenu", "editmenu", "viewmenu", "windowmenu"],
  );
  for (const role of ["undo", "redo", "cut", "copy", "paste", "selectall"])
    assert.ok(menu.editmenu.includes(role), `Edit menu lacks ${role}`);
  assert.ok(menu.appmenu.includes("quit"), "App menu lacks Quit");
  if (!packaged)
    assert.ok(menu.viewmenu.includes("toggledevtools"), "source build lacks developer tools");

  const childPath = main.path.split(":");
  for (const folder of ["/opt/homebrew/bin", "/usr/local/bin", join(homedir(), ".local", "bin")])
    if (existsSync(folder)) assert.ok(childPath.includes(folder), `child PATH lacks ${folder}`);
  assert.deepEqual(childPath.slice(0, 4), ["/usr/bin", "/bin", "/usr/sbin", "/sbin"]);

  const session = await page.evaluate(() =>
    window.agenting.terminalOpen({ consent: true, cols: 120, rows: 30 }),
  );
  assert.equal(session.shell, basename(shell));
  await page.evaluate(
    (id) =>
      window.agenting.terminalWrite({
        id,
        // QA_''DONE: the echoed command line must not contain the marker itself.
        data: `echo "QA_NODE=$(command -v node)"; echo "QA_GIT=$(command -v git)"; echo QA_''DONE\r`,
      }),
    session.id,
  );
  let output = "";
  let cursor = 0;
  // A login shell reads the user's profile first; allow up to 30 s.
  for (let n = 0; n < 600 && !output.includes("QA_DONE"); n++) {
    const read = await page.evaluate(
      (input) => window.agenting.terminalRead(input),
      { id: session.id, cursor },
    );
    output += read.data;
    cursor = read.cursor;
    await new Promise((done) => setTimeout(done, 50));
  }
  await page.evaluate((id) => window.agenting.terminalClose({ id }), session.id);
  assert.match(output, /QA_DONE/, `terminal never answered: ${output.slice(-300)}`);
  assert.match(output, /QA_NODE=\/\S+\/node/, "terminal shell cannot find node");
  assert.match(output, /QA_GIT=\/\S+\/git/, "terminal shell cannot find git");

  // Option+3 types "£" on macOS; the shortcut must still open Terminal.
  await page.evaluate(() =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "£", code: "Digit3", altKey: true, bubbles: true }),
    ),
  );
  await page.waitForFunction(() => document.title.startsWith("Terminal"), null, { timeout: 5000 });

  console.log(
    `PASS qa:macos (${packaged ? "packaged" : "source"}) — menu ${Object.keys(menu).join("/")}; child PATH ${childPath.length} folders; ` +
      `terminal ${session.shell} finds node and git; Option+3 opens Terminal`,
  );
} finally {
  await desktop.close();
  rmSync(profile, { recursive: true, force: true });
}
