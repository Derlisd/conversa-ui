import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** `lib/panel.ts` importa `server-only`: un componente de cliente que importe valores de ahí rompe la página (500 en Next). */
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "node_modules" || n.startsWith(".") ? [] : archivos(p);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

describe("componentes de cliente", () => {
  it("no importan valores de lib/panel (server-only), sólo tipos", () => {
    const malos = ["app", "components", "lib"].flatMap(archivos).filter((f) => {
      const src = readFileSync(f, "utf8");
      if (!/^\s*["']use client["']/m.test(src)) return false;
      return /^import\s+(?!type\b)[^;]*from\s+["'](@\/lib\/panel|\.\/panel)["']/m.test(src);
    });
    expect(malos).toEqual([]);
  });
});
