"use client";

import { CloudOff } from "lucide-react";
import { createContext, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";

/** La API no contesta y ya se dice arriba: cada parte espera, sin repetir el error. */
export const EnCaida = createContext(false);

export type ParteDeLaPantalla = { estado: "bien" | "cargando" | "caida"; reintentar(): void };

export const estadoDe = (caida: boolean | undefined, cargando: boolean): ParteDeLaPantalla["estado"] => (caida ? "caida" : cargando ? "cargando" : "bien");

/**
 * Si se cayeron dos partes o más no es de ninguna: se dice una vez, y así queda mientras se reintenta. La primera es la que vuelve
 * sola (la lista, con el tiempo real): cuando anda, se piden las demás.
 */
export function useCaida(partes: ParteDeLaPantalla[]) {
  const cargando = partes.some((p) => p.estado === "cargando");
  const [enCaida, setEnCaida] = useState(false);
  const ahora = partes.filter((p) => p.estado === "caida").length > 1 || (enCaida && cargando);
  if (ahora !== enCaida) setEnCaida(ahora);

  const actuales = useRef(partes);
  useEffect(() => {
    actuales.current = partes;
  });
  const reintentar = () => actuales.current.forEach((p) => p.estado === "caida" && p.reintentar());
  const primera = partes[0].estado;
  const estuvoCaida = useRef(false);
  useEffect(() => {
    if (primera === "caida") estuvoCaida.current = true;
    if (primera !== "bien" || !estuvoCaida.current) return;
    estuvoCaida.current = false;
    actuales.current.forEach((p) => p.estado === "caida" && p.reintentar());
  }, [primera]);
  return { enCaida: ahora, cargando, reintentar };
}

export function BandaCaida({ cargando, onReintentar }: { cargando: boolean; onReintentar(): void }) {
  return (
    <div role="alert" className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-bad-soft px-4 py-2 text-sm text-bad-ink">
      <p className="flex min-w-0 items-center gap-2">
        <CloudOff aria-hidden className="size-4 shrink-0" />
        <span>
          <strong className="font-semibold">No hay conexión con el servidor</strong>
          <span className="hidden @3xl/marco:inline">. Lo que escribiste no se pierde.</span>
        </span>
      </p>
      <Button type="button" variant="outline" size="sm" className="text-ink" disabled={cargando} onClick={onReintentar}>
        {cargando ? "Reintentando…" : "Reintentar"}
      </Button>
    </div>
  );
}
