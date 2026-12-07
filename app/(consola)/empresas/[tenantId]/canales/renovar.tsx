"use client";

import { useActionState } from "react";
import { renovarCredenciales, type EstadoRenovar } from "./acciones";
import { CAMPOS, type Proveedor } from "./campos";
import estilos from "../../empresas.module.css";
import propios from "./canales.module.css";

/**
 * Renovar credenciales: un form que MANDA y nunca rellena. La API no devuelve las credenciales, y
 * rellenarlas obligaría a tenerlas en claro en el servidor de la consola. Por eso todos los campos
 * arrancan vacíos, son obligatorios (se reemplaza todo) y el estado de la acción no lleva ningún
 * valor: tras mandar, React vacía el formulario solo.
 *
 * La API responde 204 sin cuerpo, así que la confirmación no puede repetir nada de lo mandado:
 * dice sólo lo que la API dijo (que las guardó) y lo que NO hizo (probarlas contra el proveedor).
 */
export function RenovarCredenciales({ tenantId, canalId, proveedor }: { tenantId: string; canalId: string; proveedor: Proveedor }) {
  const [estado, accion, pendiente] = useActionState<EstadoRenovar, FormData>(renovarCredenciales, {});

  return (
    <details className={propios.renovar}>
      <summary>Renovar credenciales</summary>
      <form action={accion}>
        <p className={estilos.ayuda} style={{ marginBottom: 14 }}>
          Reemplaza todas las credenciales del canal: completá todos los campos. Lo anterior no se muestra ni se conserva.
        </p>
        {proveedor === "META_CLOUD" ? (
          <p className={estilos.ayuda} style={{ marginBottom: 14 }} data-testid="ayuda-alta-guiada">
            Si este número se conectó con el alta guiada, para cambiar el token repetí el alta guiada con los mismos ids; acá el
            App secret tiene que ser el de la app de la plataforma.
          </p>
        ) : null}
        {estado.error ? (
          <p role="alert" className={estilos.aviso}>
            {estado.error}
          </p>
        ) : null}
        {estado.hecho ? (
          <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
            Credenciales guardadas. La consola no las probó contra el proveedor.
          </p>
        ) : null}
        <input type="hidden" name="tenant_id" value={tenantId} />
        <input type="hidden" name="canal_id" value={canalId} />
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
              required
              autoComplete={campo.secreto ? "new-password" : "off"}
              spellCheck={false}
              className={`${estilos.entrada} ${estilos.datos}`}
            />
          </div>
        ))}
        <button type="submit" disabled={pendiente} className={estilos.primario}>
          {pendiente ? "Guardando…" : "Guardar credenciales nuevas"}
        </button>
      </form>
    </details>
  );
}
