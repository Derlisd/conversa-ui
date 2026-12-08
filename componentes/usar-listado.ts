"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { DireccionOrden } from "@/components/ui";
import { TAMANIOS, hrefDeListado, totalDePaginas, type CambioConsulta, type ConfigListado, type Consulta } from "@/lib/listado";

const ESPERA_BUSQUEDA_MS = 350;

/**
 * El estado de un listado paginado en el servidor, atado a la URL: cada cambio navega (la pantalla servidor vuelve a
 * leer con los parámetros nuevos). La búsqueda espera a que se deje de escribir y REEMPLAZA la entrada del historial
 * (no una por tecla); los filtros, el orden y la página SUMAN una, para que «atrás» vuelva a la vista anterior.
 */
export function useListado({ ruta, consulta, total, config }: { ruta: string; consulta: Consulta; total: number; config?: ConfigListado }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [texto, setTexto] = useState(consulta.q);
  // La URL manda: si cambia desde afuera (atrás, enlace, «limpiar») el campo la sigue.
  const [vista, setVista] = useState(consulta.q);
  if (vista !== consulta.q) {
    setVista(consulta.q);
    setTexto(consulta.q);
  }
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (reloj.current && clearTimeout(reloj.current)), []);

  const ir = (cambio: CambioConsulta, reemplazar = false) => {
    const href = hrefDeListado(ruta, consulta, cambio, config);
    empezar(() => (reemplazar ? router.replace(href) : router.push(href)));
  };

  return {
    pendiente,
    ir,
    busqueda: (placeholder: string, etiqueta: string) => ({
      valor: texto,
      placeholder,
      etiqueta,
      formulario: { accion: ruta, ocultos: [...new URLSearchParams(hrefDeListado(ruta, consulta, { q: "" }, config).split("?")[1] ?? "").entries()] as [string, string][] },
      onCambiar: (v: string) => {
        setTexto(v);
        if (reloj.current) clearTimeout(reloj.current);
        reloj.current = setTimeout(() => ir({ q: v }, true), v === "" ? 0 : ESPERA_BUSQUEDA_MS);
      },
    }),
    paginacion: { pagina: consulta.pagina, totalPaginas: totalDePaginas(total, consulta.tamanio), onCambiar: (pagina: number) => ir({ pagina }), href: (pagina: number) => hrefDeListado(ruta, consulta, { pagina }, config) },
    filasPorPagina: { valor: consulta.tamanio, opciones: [...TAMANIOS], alCambiar: (n: number) => ir({ tamanio: n }) },
    orden: consulta.orden
      ? { por: consulta.orden, direccion: consulta.dir as DireccionOrden, alCambiar: (por: string, dir: DireccionOrden) => ir({ orden: por, dir }) }
      : { por: "", direccion: "asc" as DireccionOrden, alCambiar: (por: string, dir: DireccionOrden) => ir({ orden: por, dir }) },
    href: (cambio: CambioConsulta) => hrefDeListado(ruta, consulta, cambio, config),
  };
}
