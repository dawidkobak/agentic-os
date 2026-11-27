// node-pty 1.1.0 publishes its macOS spawn-helper without the executable bit,
// so every terminal fails with "posix_spawnp failed". Restore the bit after
// install; packaging copies it with the file. Other platforms do not use it.
import { chmodSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

if (process.platform === "darwin") {
  const root = fileURLToPath(new URL("../node_modules/node-pty/", import.meta.url));
  let prebuilds = [];
  try {
    prebuilds = readdirSync(join(root, "prebuilds"))
      .filter((name) => name.startsWith("darwin-"))
      .map((name) => join("prebuilds", name));
  } catch {
    // built from source only
  }
  for (const dir of ["build/Release", "build/Debug", ...prebuilds]) {
    const helper = join(root, dir, "spawn-helper");
    let mode;
    try {
      mode = statSync(helper).mode;
    } catch {
      continue;
    }
    if ((mode & 0o100) === 0) {
      chmodSync(helper, (mode & 0o7777) | 0o111);
      console.log(`node-pty: made ${join(dir, "spawn-helper")} executable`);
    }
  }
}
