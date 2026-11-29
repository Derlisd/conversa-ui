"use client";

import { useActionState } from "react";
import { CAMPOS } from "@/app/(consola)/empresas/[tenantId]/canales/campos";
import type { ProveedorRenovable } from "@/lib/panel";
import { renovarCredencialesAction, type EstadoRenovar } from "./acciones";
import estilos from "./canales.module.css";

/**
 * Pide TODAS las claves del proveedor: renovar las reemplaza juntas, y con una sola el canal se quedaría sin las demás.
 * Manda y nunca rellena (la API no devuelve las credenciales). Sin `required` a propósito: un campo vacío lo dice la
 * pantalla, con la lista de lo que falta, en vez de un globo del navegador que no deja rastro.
 */
export function RenovarCredenciales({ canalId, proveedor }: { canalId: string; proveedor: ProveedorRenovable }) {
  const [estado, accion, pendiente] = useActionState<EstadoRenovar, FormData>(renovarCredencialesAction.bind(null, canalId), {});
  return (
    <details className={estilos.renovar}>
      <summary>Renovar credenciales</summary>
      <form action={accion}>
        <p className={estilos.ayuda}>
          Al guardar se reemplazan <b>todas</b> las credenciales de este canal por las que escribas acá: completá todos los campos, porque lo
          anterior no se conserva. No las probamos contra el proveedor; el estado de arriba se actualiza cuando lo vuelva a medir.
        </p>
        {estado.error ? (
          <p role="alert" className={`${estilos.aviso} ${estilos.mal}`}>
            {estado.error}
          </p>
        ) : null}
        {estado.hecho ? (
          <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
            Guardamos las credenciales nuevas. Todavía no sabemos si funcionan: lo vas a ver arriba cuando se mida de nuevo.
          </p>
        ) : null}
        <input type="hidden" name="proveedor" value={proveedor} />
        {CAMPOS[proveedor].map((campo) => (
          <div className={estilos.campo} key={campo.clave}>
            <label className={estilos.etiqueta} htmlFor={`${canalId}-${campo.clave}`}>
              {campo.etiqueta}
            </label>
            <input
              id={`${canalId}-${campo.clave}`}
              name={`cred_${campo.clave}`}
              type={campo.secreto ? "password" : "text"}
              autoComplete={campo.secreto ? "new-password" : "off"}
              spellCheck={false}
              className={estilos.entrada}
            />
          </div>
        ))}
        <button type="submit" disabled={pendiente} className={estilos.primario}>
          {pendiente ? "Guardando…" : "Reemplazar todas las credenciales"}
        </button>
      </form>
    </details>
  );
}
