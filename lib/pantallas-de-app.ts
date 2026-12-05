import { readdirSync } from "node:fs";
import { join, sep } from "node:path";

/**
 * Qué rutas existen bajo `app/`, leído del disco. Lo usan SÓLO los dos tests que atan una lista escrita a mano a las rutas
 * reales (`lib/proxy.test.ts`: el matcher de `proxy.ts`; `e2e/build.spec.ts`: las pantallas que barre el build). No lo importa
 * nada de `app/`.
 *
 * **No hay una lista de grupos de rutas** (`(consola)`, `(panel)`…) a propósito: una lista así se evade con el grupo siguiente
 * (`app/(cliente)/facturas/page.tsx` dejaría los dos tests verdes y la pantalla sin proxy ni barrido). Un grupo se reconoce por
 * su forma, `(nombre)`, y no cuenta como segmento de la URL.
 *
 * Una ruta es un `page` o un `route` (`.tsx`, `.ts`, `.jsx` o `.js`): un `page.jsx` o un `route.ts` también sirven una URL.
 * Los que están sueltos en la raíz de `app/` (`app/route.ts`, que es `/`) no son una sección y quedan fuera: `/` no va al matcher.
 */
const ARCHIVO_DE_RUTA = /^(page|route)\.(tsx|ts|jsx|js)$/;
const ARCHIVO_DE_PANTALLA = /^page\.(tsx|ts|jsx|js)$/;
const esGrupo = (nombre: string) => /^\(.+\)$/.test(nombre);

function archivosDe(dir: string, patron: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return archivosDe(ruta, patron);
    return patron.test(e.name) ? [ruta] : [];
  });
}

/** El primer segmento de la URL de un archivo bajo `raiz` (saltando los grupos), o `null` si está suelto en la raíz. */
function seccionDe(raiz: string, archivo: string): string | null {
  const segmentos = archivo.slice(raiz.length + 1).split(sep);
  return segmentos.slice(0, -1).find((s) => !esGrupo(s)) ?? null;
}

/** Las secciones de primer nivel de la URL (`hoy`, `mi-empresa`…) que tienen alguna ruta (`page` o `route`) debajo, en cualquier grupo. */
export function seccionesConRuta(raiz: string): string[] {
  const secciones = archivosDe(raiz, ARCHIVO_DE_RUTA).map((f) => seccionDe(raiz, f));
  return [...new Set(secciones.filter((s): s is string => s !== null))].sort();
}

/** Cada pantalla (`page.*`) bajo `raiz`, en cualquier grupo, con su sección. Las rutas `route.*` no son pantallas. */
export function pantallasDeApp(raiz: string): { archivo: string; seccion: string | null }[] {
  return archivosDe(raiz, ARCHIVO_DE_PANTALLA).map((archivo) => ({ archivo, seccion: seccionDe(raiz, archivo) }));
}
