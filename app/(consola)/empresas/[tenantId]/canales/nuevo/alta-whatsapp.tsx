"use client";

import Link from "next/link";
import { useActionState } from "react";
import { BotonEnviar, Button, Campo, Input, Nota, SeccionFormulario } from "@/components/ui";
import { altaWhatsapp, type EstadoAltaWhatsapp } from "../acciones";

const ETIQUETA_RESULTADO = {
  CREADO: "",
  ACTUALIZADO: " (ya estaba conectado; se actualizó)",
  REACTIVADO: " (reactivado)",
} as const;

/**
 * Alta guiada de un número de WhatsApp (Meta): la API comprueba todo con Meta y crea el canal.
 * El token se escribe cada vez y nunca vuelve del servidor: el estado sólo lleva los ids.
 */
export function AltaWhatsapp({ tenantId, onCancelar }: { tenantId: string; onCancelar?: () => void }) {
  const [estado, accion, pendiente] = useActionState<EstadoAltaWhatsapp, FormData>(altaWhatsapp, {});

  if (estado.hecho) {
    const h = estado.hecho;
    return (
      <div role="status">
        <Nota tono="ok">
          <p>
            <b>Conectado: {h.telefono}</b>
            {h.nombre_verificado ? ` — ${h.nombre_verificado}` : ""}
            {ETIQUETA_RESULTADO[h.resultado]}
          </p>
          {h.avisos.length > 0 ? (
            <ul>
              {h.avisos.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2">
            <Link href={`/empresas/${tenantId}/canales`} className="font-medium underline underline-offset-4">
              Ir a la lista de canales
            </Link>
          </p>
        </Nota>
      </div>
    );
  }

  const invalido = (campo: string) => (estado.campo === campo ? true : undefined);

  return (
    <form action={accion} className="flex flex-col gap-4">
      {estado.error ? (
        <Nota tono="bad">{estado.error}</Nota>
      ) : null}
      <input type="hidden" name="tenant_id" value={tenantId} />
      <Nota tono="info">
        La empresa puede conectar su número sola, con la guía paso a paso de su panel (Canales → Conectar WhatsApp). Usá este formulario solo si ya tenés los tres datos, generados con la app de Novasis.
      </Nota>
      <SeccionFormulario titulo="Número de WhatsApp (Meta)">
        <Campo etiqueta="Identificador de la cuenta de mensajes (WABA)" requerido>
          <Input name="waba_id" inputMode="numeric" required autoComplete="off" spellCheck={false} defaultValue={estado.valores?.waba_id ?? ""} aria-invalid={invalido("waba_id")} className="font-mono" />
        </Campo>
        <Campo etiqueta="Phone Number ID (id del número)" requerido>
          <Input
            name="phone_number_id"
            inputMode="numeric"
            required
            autoComplete="off"
            spellCheck={false}
            defaultValue={estado.valores?.phone_number_id ?? ""}
            aria-invalid={invalido("phone_number_id")}
            className="font-mono"
          />
        </Campo>
        <Campo etiqueta="Identificador de acceso (Access token)" requerido ayuda="El del negocio del cliente. Se comprueba con Meta y se guarda cifrado; no se vuelve a mostrar.">
          <Input name="access_token" type="password" required autoComplete="new-password" spellCheck={false} aria-invalid={invalido("access_token")} className="font-mono" />
        </Campo>
      </SeccionFormulario>
      <div className="flex justify-end gap-2">
        {onCancelar ? (
          <Button type="button" variant="outline" onClick={onCancelar}>
            Cancelar
          </Button>
        ) : null}
        <BotonEnviar disabled={pendiente}>
          {pendiente ? "Comprobando con Meta…" : "Conectar el número"}
        </BotonEnviar>
      </div>
    </form>
  );
}
