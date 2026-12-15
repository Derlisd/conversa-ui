"use client";

import { Bot, Building2, Globe, KeyRound, MessageSquare, Plug, Receipt, Route, Users, Webhook } from "lucide-react";
import { usePathname } from "next/navigation";
import { Navegacion } from "@/components/shell/navegacion";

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
 * Son las diez pantallas que hay; cada una lleva su ícono de lucide. Una pantalla nueva del panel entra acá A MANO: no hay otra lista de las pantallas del panel
 * que la gobierne (el matcher de `proxy.ts` sí está atado por test, pero no dice cómo se llama cada una).
 */
export const SECCIONES_DEL_PANEL = [
  { href: "/mi-empresa", nombre: "Mi empresa", icono: Building2 },
  { href: "/canales", nombre: "Canales", icono: MessageSquare },
  { href: "/bot", nombre: "Bot", icono: Bot },
  { href: "/integracion-crm", nombre: "Integración CRM", icono: Plug },
  { href: "/ruteo", nombre: "Ruteo", icono: Route },
  { href: "/costos", nombre: "Costos", icono: Receipt },
  { href: "/equipo", nombre: "Equipo", icono: Users },
  { href: "/llaves", nombre: "Llaves de API", icono: KeyRound },
  { href: "/hosts", nombre: "Hosts permitidos", icono: Globe },
  { href: "/webhooks", nombre: "Webhooks", icono: Webhook },
] as const;

const ETIQUETA = "Panel de tu empresa";

export function RielDelPanel() {
  return <Navegacion etiqueta={ETIQUETA} secciones={SECCIONES_DEL_PANEL} ruta={usePathname()} />;
}

/** Lo que se ve mientras `usePathname()` se resuelve: la misma navegación sin la sección marcada, para que el marco no salte. */
export function RielDelPanelVacio() {
  return <Navegacion etiqueta={ETIQUETA} secciones={SECCIONES_DEL_PANEL} />;
}
