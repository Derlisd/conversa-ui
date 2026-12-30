"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar, cn, Skeleton } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import type { Token } from "@/lib/bandeja/redactor";
import type { Paginado, Persona, RespuestaRapida } from "@/lib/bandeja/tipos";

const CUANTAS = 8;
const ESPERA_MS = 120;

export type Sugerencia = { tipo: "rapida"; dato: RespuestaRapida } | { tipo: "mencion"; dato: Persona };
const idDe = (s: Sugerencia) => (s.tipo === "rapida" ? s.dato.id : s.dato.usuario_id);

/** Lo que coincide con el «/…» o el «@…» que se está escribiendo. La búsqueda la hace la API. */
export function useSugerencias(token: Token | null): { fase: "cargando" | "listo" | "error"; items: Sugerencia[] } {
  const clave = token && `${token.tipo}:${token.q}`;
  const [leido, setLeido] = useState<{ clave: string; fase: "listo" | "error"; items: Sugerencia[] } | null>(null);
  const tipo = token?.tipo;
  const q = token?.q;
  useEffect(() => {
    if (!clave || q === undefined) return;
    const control = new AbortController();
    const consulta = new URLSearchParams({ tamanio: String(CUANTAS) });
    if (q) consulta.set("q", q);
    const terminar = (fase: "listo" | "error", items: Sugerencia[]) => !control.signal.aborted && setLeido({ clave, fase, items });
    const buscar = async (): Promise<Sugerencia[]> =>
      tipo === "rapida"
        ? (await pedir<Paginado<RespuestaRapida>>("respuestas", { consulta, signal: control.signal })).items.map((dato) => ({ tipo: "rapida", dato }))
        : (await pedir<Paginado<Persona>>("personas", { consulta, signal: control.signal })).items.map((dato) => ({ tipo: "mencion", dato }));
    const espera = setTimeout(() => buscar().then((items) => terminar("listo", items), () => terminar("error", [])), ESPERA_MS);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [clave, tipo, q]);
  if (leido && leido.clave === clave) return leido;
  // Mientras llega lo nuevo quedan las de recién: la lista no parpadea con cada letra.
  return { fase: "cargando", items: leido && tipo && leido.clave.startsWith(tipo) ? leido.items : [] };
}

type Props = {
  id: string;
  tipo: Token["tipo"];
  /** Todavía no se escribió nada después del signo: una lista vacía es que no hay ninguna. */
  sinBuscar: boolean;
  administra: boolean;
  fase: "cargando" | "listo" | "error";
  items: Sugerencia[];
  activa: number;
  onElegir(s: Sugerencia): void;
};

export const idDeOpcion = (id: string, s: Sugerencia) => `${id}-${idDe(s)}`;

/** La lista sobre el redactor. El foco no sale del texto: la opción activa se anuncia con `aria-activedescendant`. */
export function Sugerencias({ id, tipo, sinBuscar, administra, fase, items, activa, onElegir }: Props) {
  const lista = useRef<HTMLUListElement>(null);
  useEffect(() => {
    lista.current?.children[activa]?.scrollIntoView({ block: "nearest" });
  }, [activa]);
  const ninguna = tipo === "rapida" && sinBuscar;
  const nada = ninguna ? "Todavía no hay respuestas rápidas." : tipo === "rapida" ? "Ninguna respuesta rápida coincide" : "Ninguna persona coincide";
  return (
    <div className="absolute inset-x-0 bottom-full z-20 mb-1 overflow-hidden rounded-xl border border-line bg-popover text-popover-foreground shadow-lg">
      {!items.length && (
        <p role="status" className="px-3 py-2.5 text-sm text-muted-foreground">
          {fase === "cargando" ? <Skeleton className="h-4 w-40" /> : fase === "error" ? "No pudimos buscar. Seguí escribiendo para probar de nuevo." : nada}
          {fase === "listo" && ninguna &&
            (administra ? (
              <>
                {" "}
                <Link href="/ajustes-bandeja/respuestas" className="font-medium text-primary underline-offset-4 hover:underline">
                  Crear la primera
                </Link>
              </>
            ) : (
              " Las crea un administrador, en Ajustes de la bandeja."
            ))}
        </p>
      )}
      <ul ref={lista} id={id} role="listbox" aria-label={tipo === "rapida" ? "Respuestas rápidas" : "Personas"} aria-busy={fase === "cargando"} className={cn("max-h-[min(16rem,35dvh)] overflow-y-auto overscroll-contain p-1", !items.length && "hidden")}>
        {items.map((s, i) => (
          <li
            key={idDe(s)}
            id={idDeOpcion(id, s)}
            role="option"
            aria-selected={i === activa}
            // Sin sacar el foco del texto (y, en el teléfono, sin cerrar el teclado).
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onElegir(s)}
            className={cn("flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm hover:bg-muted", i === activa && "bg-primary/10")}
          >
            {s.tipo === "rapida" ? (
              <>
                <span className="shrink-0 font-mono text-xs font-medium text-primary">/{s.dato.atajo}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{s.dato.titulo}</span>
                  <span className="truncate text-xs text-muted-foreground">{s.dato.texto}</span>
                </span>
              </>
            ) : (
              <>
                <Avatar nombre={s.dato.nombre} tamano="sm" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium">{s.dato.nombre}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{s.dato.conectado && s.dato.estado === "DISPONIBLE" ? "Disponible" : "Ausente"}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
