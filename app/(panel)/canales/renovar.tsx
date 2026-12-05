"use client";

import { useActionState, useState } from "react";
import { esClaveSecreta, etiquetaDeClave } from "@/lib/credenciales";
import { renovarCredencialesAction, type EstadoRenovar } from "./acciones";
import estilos from "./canales.module.css";

/**
 * Pide TODAS las claves que la API dice que el canal necesita: renovar las reemplaza juntas, y con una sola el canal
 * se quedaría sin las demás. Manda y nunca rellena (la API no devuelve las credenciales).
 *
 * Los valores se CONSERVAN si la acción vuelve con error: React 19 resetea el formulario al terminar la acción, y quien
 * se olvidó de UNA clave retipearía el token entero. Por eso los inputs son CONTROLADOS por estado del cliente, y se
 * vacían sólo cuando se guardó. NO se usa `onSubmit` + `preventDefault`: sin `action` en el `<form>`, un envío antes de
 * hidratar o sin JavaScript sería un GET nativo con las credenciales en la URL (historial, logs). Con `action={...}`
 * degrada a un POST real a la Server Action. La acción no devuelve ningún valor: no hay viaje de vuelta con credenciales.
 *
 * Sin `required` a propósito: un campo vacío lo dice la pantalla, con la lista de lo que falta.
 */
export function RenovarCredenciales({ canalId, claves }: { canalId: string; claves: readonly string[] }) {
  const [valores, setValores] = useState<Record<string, string>>({});
  // La Server Action va DIRECTA (bind), no envuelta en una función del cliente: sólo así React la deja como destino real del
  // `<form>` antes de hidratar (progressive enhancement). Una función del cliente quedaría como "form inesperadamente enviado".
  const [estado, accion, pendiente] = useActionState<EstadoRenovar, FormData>(renovarCredencialesAction.bind(null, canalId), {});
  // Se vacía sólo cuando la acción dice que se guardó. Ajuste de estado durante el render (patrón de React), no un efecto.
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) {
    setVisto(estado);
    if (estado.hecho) setValores({});
  }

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
        {claves.map((clave) => (
          <div className={estilos.campo} key={clave}>
            <label className={estilos.etiqueta} htmlFor={`${canalId}-${clave}`}>
              {etiquetaDeClave(clave)}
            </label>
            <input
              id={`${canalId}-${clave}`}
              name={`cred_${clave}`}
              type={esClaveSecreta(clave) ? "password" : "text"}
              autoComplete={esClaveSecreta(clave) ? "new-password" : "off"}
              value={valores[clave] ?? ""}
              onChange={(e) => setValores((v) => ({ ...v, [clave]: e.target.value }))}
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
