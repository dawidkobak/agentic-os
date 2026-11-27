import type { MenuItemConstructorOptions } from "electron";

/**
 * The application menu, or null for none.
 *
 * Windows and Linux keep the menu bar hidden. macOS routes the standard
 * editing keys (Cmd+C/V/X/A/Z) and Cmd+Q through the application menu, so
 * without one they stop working there. Builds run from source also get
 * reload and developer tools; packaged builds never do.
 */
export function applicationMenuTemplate(
  platform: NodeJS.Platform,
  packaged: boolean,
): MenuItemConstructorOptions[] | null {
  if (platform !== "darwin") return null;
  return [
    { role: "appMenu" },
    { role: "editMenu" },
    ...(packaged ? [] : [{ role: "viewMenu" } as const]),
    { role: "windowMenu" },
  ];
}
