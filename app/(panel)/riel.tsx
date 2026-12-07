"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import estilos from "./panel.module.css";

/**
 * La navegación del panel: sin ella el panel era un viaje de ida (desde Canales, Llaves, Hosts o Webhooks la única salida era
 * "Salir", que cierra la sesión). Molde: `(consola)/riel.tsx`. La sección actual lleva `aria-current="page"`.
 *
 * **El nombre accesible NO puede ser "Secciones", que es el del riel del operador** (`(consola)/riel.tsx:68`).
 * `entrar.spec.ts:208` distingue los dos marcos por ese nombre —que el cliente que escribe `/hoy` a mano NO reciba el
 * riel del operador—, y `getByRole` compara el nombre accesible **por substring** si no se le dice `exact`: un nombre
 * del panel que contenga "Secciones" dejaría esa prueba sin forma de fallar. Dos públicos distintos, dos landmarks
 * con nombres distintos.
 *
 * Son las seis pantallas que hay. Una pantalla nueva del panel entra acá A MANO: no hay otra lista de las pantallas del panel
 * que la gobierne (el matcher de `proxy.ts` sí está atado por test, pero no dice cómo se llama cada una).
 */
export const SECCIONES_DEL_PANEL = [
  { href: "/mi-empresa", nombre: "Mi empresa" },
  { href: "/canales", nombre: "Canales" },
  { href: "/bot", nombre: "Bot" },
  { href: "/llaves", nombre: "Llaves de API" },
  { href: "/hosts", nombre: "Hosts permitidos" },
  { href: "/webhooks", nombre: "Webhooks" },
] as const;

export function RielDelPanel() {
  const ruta = usePathname();
  return (
    <nav className={estilos.riel} aria-label="Panel de tu empresa">
      {SECCIONES_DEL_PANEL.map(({ href, nombre }) => (
        <Link key={href} href={href} className={estilos.enlace} aria-current={ruta === href || ruta.startsWith(`${href}/`) ? "page" : undefined}>
          {nombre}
        </Link>
      ))}
    </nav>
  );
}

/** Lo que se ve mientras `usePathname()` se resuelve: el mismo `<nav>` sin la sección marcada, para que el marco no salte. */
export function RielDelPanelVacio() {
  return (
    <nav className={estilos.riel} aria-label="Panel de tu empresa">
      {SECCIONES_DEL_PANEL.map(({ href, nombre }) => (
        <Link key={href} href={href} className={estilos.enlace}>
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
