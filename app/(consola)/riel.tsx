"use client";

import { Building2, ChartColumn, CircleUser, Clock, ShieldCheck } from "lucide-react";
import { usePathname } from "next/navigation";
import { Navegacion, type SeccionNav } from "@/components/shell/navegacion";

/**
 * La navegación de la consola (la barra lateral del marco), con los íconos de lucide.
 *
 * **Cinco secciones: Hoy, Empresas, Consumo, Operadores, Tu cuenta.**
 *
 * El mockup trae una sexta, **Plantillas**, y NO se porta a propósito: no hay
 * nada en el backend para plantillas de WhatsApp, y el anti-objetivo §5 del
 * diseño prohíbe prometer botones que no hacen nada. Plantillas es su propio
 * proyecto (los mensajes de plantilla de WhatsApp Business, con su aprobación
 * de Meta); cuando exista, vuelve al riel entre Empresas y Consumo con el mismo
 * SVG del mockup (`rect` 4,4 16x16 + dos líneas de texto).
 *
 * **Canales tampoco** (ruling P2-K, mismo criterio): no se promete navegación que no existe. No se construyó una
 * vista global de canales porque "Hoy" ya es esa vista (todos los canales de todas las empresas, con su estado de
 * fallo): dos pantallas para lo mismo es peor que una. Los canales de una empresa se entran por Empresas -> fila -> Canales.
 */
const SECCIONES: readonly SeccionNav[] = [
  { href: "/hoy", nombre: "Hoy", icono: Clock },
  { href: "/empresas", nombre: "Empresas", icono: Building2 },
  { href: "/consumo", nombre: "Consumo", icono: ChartColumn },
  { href: "/operadores", nombre: "Operadores", icono: ShieldCheck },
  { href: "/cuenta", nombre: "Tu cuenta", icono: CircleUser, abajo: true },
];

const ETIQUETA = "Secciones";

export function Riel() {
  return <Navegacion etiqueta={ETIQUETA} secciones={SECCIONES} ruta={usePathname()} />;
}

/** El fallback del Suspense: la misma navegación sin la sección marcada (el marco no salta). */
export function RielVacio() {
  return <Navegacion etiqueta={ETIQUETA} secciones={SECCIONES} />;
}
