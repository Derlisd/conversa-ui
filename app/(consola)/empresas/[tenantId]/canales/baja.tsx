"use client";

import { AccionConDialogo } from "../../../accion-con-dialogo";
import { bajaCanal, reactivarCanal } from "./acciones";

/** «Dar de baja» (con motivo) o «Reactivar» un canal. Un canal de baja ni recibe ni envía; se puede reactivar. */
export function BajaDeCanal({ tenantId, canalId, identificador, dadoDeBaja }: { tenantId: string; canalId: string; identificador: string; dadoDeBaja: boolean }) {
  return dadoDeBaja ? (
    <AccionConDialogo
      accion={reactivarCanal.bind(null, tenantId, canalId)}
      boton="Reactivar"
      contexto={identificador}
      variante="default"
      titulo="Reactivar el canal"
      mensaje={<>El canal {identificador} vuelve a recibir y enviar mensajes.</>}
      confirmar="Reactivar el canal"
      enCurso="Reactivando…"
    />
  ) : (
    <AccionConDialogo
      accion={bajaCanal.bind(null, tenantId, canalId)}
      boton="Dar de baja"
      contexto={identificador}
      destructivo
      motivo
      titulo="Dar de baja el canal"
      mensaje={<>El canal {identificador} deja de recibir y de enviar mensajes. No se borra nada: lo podés reactivar cuando quieras.</>}
      confirmar="Dar de baja el canal"
      enCurso="Dando de baja…"
    />
  );
}
