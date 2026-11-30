/// <reference types="vite/client" />
import { isTauri } from "@tauri-apps/api/core";

if (import.meta.env.DEV && !isTauri()) {
  const { installBrowserPreview } = await import("./browser-preview");
  installBrowserPreview();
}

await import("./main");
