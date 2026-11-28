"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import estilos from "./consola.module.css";

/**
 * El riel de navegación, portado de `nav.riel` de `docs/mockup-consola.html`
 * con sus SVG inline y sus `aria-label`.
 *
 * **Cuatro secciones: Hoy, Empresas, Consumo, Tu cuenta.**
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
const SECCIONES: { href: string; nombre: string; abajo?: boolean; icono: ReactNode }[] = [
  {
    href: "/hoy",
    nombre: "Hoy",
    icono: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </>
    ),
  },
  {
    href: "/empresas",
    nombre: "Empresas",
    icono: (
      <>
        <path d="M4 20V7l7-3 7 3v13" />
        <path d="M9 20v-5h4v5" />
      </>
    ),
  },
  {
    href: "/consumo",
    nombre: "Consumo",
    icono: <path d="M4 18V9M10 18V5M16 18v-6M22 18H2" />,
  },
  {
    href: "/cuenta",
    nombre: "Tu cuenta",
    abajo: true,
    icono: (
      <>
        <circle cx="12" cy="9" r="3.4" />
        <path d="M5.5 19.5a6.8 6.8 0 0 1 13 0" />
      </>
    ),
  },
];

export function Riel() {
  const ruta = usePathname();

  return (
    <nav className={estilos.riel} aria-label="Secciones">
      <div className={estilos.marca} aria-hidden="true">
        C
      </div>
      {SECCIONES.map(({ href, nombre, abajo, icono }) => {
        const activa = ruta === href || ruta.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={abajo ? `${estilos.nodo} ${estilos.abajo}` : estilos.nodo}
            aria-current={activa ? "page" : undefined}
            aria-label={nombre}
            title={nombre}
          >
            {activa ? <span className={estilos.glo} /> : null}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {icono}
            </svg>
          </Link>
        );
      })}
    </nav>
  );
}
