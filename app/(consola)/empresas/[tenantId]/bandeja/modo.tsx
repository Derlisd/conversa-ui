"use client";

import { useState, useTransition } from "react";
import { Button, Card, DialogoConfirmar, Etiqueta, Nota } from "@/components/ui";
import { CONSECUENCIAS } from "@/lib/bandeja/cambio-de-modo";
import type { EstadoAccion } from "@/lib/formulario";
import type { ModoBandeja } from "@/lib/operador";
import { FICHA } from "../../../estilos";
import { cambiarModoDeEmpresaAction } from "./acciones";

const CAMBIO = {
  CONECTA: { boton: "Pasar a la bandeja de Conecta", confirmar: "Pasar a Conecta" },
  CHATWOOT: { boton: "Volver a Chatwoot", confirmar: "Sí, volver a Chatwoot" },
} as const;

const SIN_TOPE = "Esta empresa no tiene un límite mensual de IA: el gasto no se frena solo. Conviene ponerle uno antes de pasarla.";

/** Dónde atiende la empresa. No es la conexión con Chatwoot, que va aparte en la misma pantalla. */
export function ModoDeLaBandeja({ tenantId, empresa, actual }: { tenantId: string; empresa: string; actual: ModoBandeja }) {
  const destino = actual.modo === "CONECTA" ? "CHATWOOT" : "CONECTA";
  const cambio = CAMBIO[destino];
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  return (
    <Card className={FICHA}>
      <h2 className="font-display text-base font-semibold text-ink">Dónde atiende esta empresa</h2>
      <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
        Hoy sus conversaciones se atienden en <Etiqueta tono="info">{actual.modo === "CONECTA" ? "la bandeja de Conecta" : "Chatwoot"}</Etiqueta>
      </p>
      {actual.sin_tope && <Nota tono="warn">{SIN_TOPE}</Nota>}
      {aviso.hecho && (
        <div role="status">
          <Nota tono="ok">{aviso.hecho}</Nota>
        </div>
      )}
      <div>
        <Button type="button" variant="outline" onClick={() => { setAviso({}); setAbierto(true); }}>
          {cambio.boton}
        </Button>
      </div>
      {abierto && (
        <DialogoConfirmar
          abierto
          titulo={`${cambio.boton}: ${empresa}`}
          mensaje={
            <>
              {CONSECUENCIAS[destino]} Avisale a la empresa antes de cambiar.
              {destino === "CONECTA" && actual.sin_tope && <strong className="text-warn-ink"> {SIN_TOPE}</strong>}
            </>
          }
          textoConfirmar={cambio.confirmar}
          textoEnviando="Cambiando…"
          escribir={destino === "CONECTA" ? { valor: "CONECTA" } : undefined}
          enviando={enviando}
          error={aviso.error}
          onCerrar={() => setAbierto(false)}
          onConfirmar={() =>
            iniciar(async () => {
              const r = await cambiarModoDeEmpresaAction(tenantId, destino);
              setAviso(r);
              if (!r.error) setAbierto(false);
            })
          }
        />
      )}
    </Card>
  );
}
