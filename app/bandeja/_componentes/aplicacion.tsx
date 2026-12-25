"use client";

import type { RolUsuario } from "@/lib/bandeja/tipos";
import { MarcoBandeja } from "./marco";

export type Contexto = { yo: string; rol: RolUsuario; soloLectura: boolean };

export function AplicacionBandeja({ contexto }: { contexto: Contexto }) {
  return (
    <MarcoBandeja
      abierta={false}
      onVolver={() => undefined}
      cabecera={<h1 className="font-display text-base font-bold">Bandeja</h1>}
      aviso={contexto.soloLectura && <p className="shrink-0 bg-info-soft px-4 py-2 text-sm font-medium text-info-ink">Solo lectura: las conversaciones se atienden en otra herramienta</p>}
      navegacion={null}
      lista={null}
      hilo={null}
    />
  );
}
