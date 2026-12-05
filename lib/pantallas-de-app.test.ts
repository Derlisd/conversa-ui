import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { pantallasDeApp, seccionesConRuta } from "./pantallas-de-app";

const raiz = mkdtempSync(join(tmpdir(), "app-"));
afterAll(() => rmSync(raiz, { recursive: true, force: true }));
function toca(rel: string) {
  mkdirSync(dirname(join(raiz, rel)), { recursive: true });
  writeFileSync(join(raiz, rel), "");
}
toca("route.ts"); // `/`: suelto en la raíz, no es una sección
toca("entrar/page.tsx");
toca("(uno)/hoy/page.tsx");
toca("(uno)/hoy/detalle/page.tsx");
toca("(otro)/grupo-nuevo/facturas/page.tsx"); // un grupo que ninguna lista conoce
toca("(otro)/solo-jsx/page.jsx"); // no es `.tsx`
toca("(otro)/solo-ruta/route.ts"); // una ruta, no una pantalla
toca("(otro)/vacia/layout.tsx"); // sin página ni ruta: no es sección

describe("pantallas-de-app", () => {
  it("las secciones salen de cualquier grupo, sin segmento de grupo, y ven page.jsx y route.ts", () => {
    expect(seccionesConRuta(raiz)).toEqual(["entrar", "grupo-nuevo", "hoy", "solo-jsx", "solo-ruta"]);
  });
  it("las pantallas no cuentan las rutas ni lo suelto en la raíz", () => {
    expect(pantallasDeApp(raiz).map((p) => p.seccion).sort()).toEqual(["entrar", "grupo-nuevo", "hoy", "hoy", "solo-jsx"]);
  });
});
