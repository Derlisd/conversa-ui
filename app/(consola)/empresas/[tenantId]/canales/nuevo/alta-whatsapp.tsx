"use client";

import Link from "next/link";
import { useActionState } from "react";
import { altaWhatsapp, type EstadoAltaWhatsapp } from "../acciones";
import estilos from "../../../empresas.module.css";

const ETIQUETA_RESULTADO = {
  CREADO: "",
  ACTUALIZADO: " (ya estaba conectado; se actualizó)",
  REACTIVADO: " (reactivado)",
} as const;

/**
 * Alta guiada de un número de WhatsApp (Meta): la API comprueba todo con Meta y crea el canal.
 * El token se escribe cada vez y nunca vuelve del servidor: el estado sólo lleva los ids.
 */
export function AltaWhatsapp({ tenantId }: { tenantId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoAltaWhatsapp, FormData>(altaWhatsapp, {});

  if (estado.hecho) {
    const h = estado.hecho;
    return (
      <div role="status" className={estilos.formulario}>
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
        <Link href={`/empresas/${tenantId}/canales`}>Ir a la lista de canales</Link>
      </div>
    );
  }

  const invalido = (campo: string) => (estado.campo === campo ? true : undefined);

  return (
    <form action={accion} className={estilos.formulario}>
      {estado.error ? (
        <p role="alert" id="error-alta-whatsapp" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      <input type="hidden" name="tenant_id" value={tenantId} />
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="waba_id">
          Id de la cuenta de WhatsApp (WABA)
        </label>
        <input id="waba_id" name="waba_id" inputMode="numeric" required autoComplete="off" spellCheck={false} defaultValue={estado.valores?.waba_id ?? ""} aria-invalid={invalido("waba_id")} className={`${estilos.entrada} ${estilos.datos}`} />
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="phone_number_id">
          Id del número
        </label>
        <input id="phone_number_id" name="phone_number_id" inputMode="numeric" required autoComplete="off" spellCheck={false} defaultValue={estado.valores?.phone_number_id ?? ""} aria-invalid={invalido("phone_number_id")} className={`${estilos.entrada} ${estilos.datos}`} />
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="access_token">
          Token del negocio del cliente
        </label>
        <input id="access_token" name="access_token" type="password" required autoComplete="new-password" spellCheck={false} aria-invalid={invalido("access_token")} className={`${estilos.entrada} ${estilos.datos}`} />
        <p className={estilos.ayuda}>Se comprueba con Meta y se guarda cifrado; no se vuelve a mostrar.</p>
      </div>
      <button type="submit" disabled={pendiente} className={estilos.primario}>
        {pendiente ? "Comprobando con Meta…" : "Conectar el número"}
      </button>
    </form>
  );
}
