"use client";

import { CloudOff } from "lucide-react";
import { createContext, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import type { Falla } from "@/lib/bandeja/errores";

/** La API no contesta y ya se dice arriba: la parte que falló por eso espera, sin repetirlo. Cualquier otro error se muestra igual. */
export const EnCaida = createContext(false);

export type ParteDeLaPantalla = { /** `caida`: la API no contestó. `fallo`: contestó con un error suyo. */ estado: "bien" | "cargando" | "caida" | "fallo"; reintentar(): void };

export const estadoDe = (falla: Falla | undefined, cargando: boolean): ParteDeLaPantalla["estado"] => (falla === "sin_respuesta" ? "caida" : falla ? "fallo" : cargando ? "cargando" : "bien");

const rota = (p: ParteDeLaPantalla) => p.estado === "caida" || p.estado === "fallo";

/**
 * Si dos partes o más se quedaron sin respuesta, o fallaron junto con la lista, no es de ninguna: se dice una vez, y así queda
 * mientras se reintenta. Con las novedades cortadas (`sinNovedades`) alcanza una sola parte sin respuesta. La primera es la lista, que vuelve sola (con el tiempo real): cuando anda, se piden las demás.
 */
export function useCaida(partes: ParteDeLaPantalla[], sinNovedades = false) {
  const cargando = partes.some((p) => p.estado === "cargando");
  const [enCaida, setEnCaida] = useState(false);
  const ahora = partes.filter((p) => p.estado === "caida").length > (sinNovedades ? 0 : 1) || (rota(partes[0]) && partes.filter(rota).length > 1) || (enCaida && cargando);
  if (ahora !== enCaida) setEnCaida(ahora);

  const actuales = useRef(partes);
  useEffect(() => {
    actuales.current = partes;
  });
  const reintentar = () => actuales.current.forEach((p) => rota(p) && p.reintentar());
  const primera = partes[0].estado;
  const estuvoCaida = useRef(false);
  useEffect(() => {
    if (primera === "caida" || primera === "fallo") estuvoCaida.current = true;
    if (primera !== "bien" || !estuvoCaida.current) return;
    estuvoCaida.current = false;
    actuales.current.forEach((p) => rota(p) && p.reintentar());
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
