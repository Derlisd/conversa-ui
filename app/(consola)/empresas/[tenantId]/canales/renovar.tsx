"use client";

import { useActionState } from "react";
import { ChevronRight } from "lucide-react";
import { BotonEnviar, Campo, Input, Nota, useRemontarAlOcultarse } from "@/components/ui";
import { renovarCredenciales, type EstadoRenovar } from "./acciones";
import { CAMPOS, type Proveedor } from "./campos";

/**
 * Renovar credenciales: un form que MANDA y nunca rellena. La API no devuelve las credenciales, y
 * rellenarlas obligaría a tenerlas en claro en el servidor de la consola. Por eso todos los campos
 * arrancan vacíos, son obligatorios (se reemplaza todo) y el estado de la acción no lleva ningún
 * valor: tras mandar, React vacía el formulario solo.
 *
 * La API responde 204 sin cuerpo, así que la confirmación no puede repetir nada de lo mandado:
 * dice sólo lo que la API dijo (que las guardó) y lo que NO hizo (probarlas contra el proveedor).
 */
export function RenovarCredenciales(props: { tenantId: string; canalId: string; proveedor: Proveedor }) {
  // Al salir de la pantalla (Activity) se remonta: lo tipeado no queda esperando en el DOM oculto ni reaparece con «Atrás».
  const ronda = useRemontarAlOcultarse();
  return <Renovar key={ronda} {...props} />;
}

function Renovar({ tenantId, canalId, proveedor }: { tenantId: string; canalId: string; proveedor: Proveedor }) {
  const [estado, accion, pendiente] = useActionState<EstadoRenovar, FormData>(renovarCredenciales, {});

  return (
    <details className="group rounded-xl border border-line">
      <summary className="flex cursor-pointer items-center gap-1.5 px-3 py-2 text-sm font-medium text-ink select-none">
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        Renovar credenciales
      </summary>
      <form action={accion} className="flex flex-col gap-3 border-t border-line p-3">
        <p className="text-xs text-muted-foreground">
          Reemplaza todas las credenciales del canal: completá todos los campos. Lo anterior no se muestra ni se conserva.
        </p>
        {proveedor === "META_CLOUD" ? (
          <p className="text-xs text-muted-foreground" data-testid="ayuda-alta-guiada">
            Si este número se conectó con el alta guiada, para cambiar el token repetí el alta guiada con los mismos ids; acá el
            App secret tiene que ser el de la app de la plataforma.
          </p>
        ) : null}
        {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
        {estado.hecho ? (
          <div role="status">
            <Nota tono="ok">Credenciales guardadas. La consola no las probó contra el proveedor.</Nota>
          </div>
        ) : null}
        <input type="hidden" name="tenant_id" value={tenantId} />
        <input type="hidden" name="canal_id" value={canalId} />
        <input type="hidden" name="proveedor" value={proveedor} />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-3">
          {CAMPOS[proveedor].map((campo) => (
            <Campo etiqueta={campo.etiqueta} requerido key={campo.clave} id={`${canalId}-${campo.clave}`}>
              <Input
                name={`cred_${campo.clave}`}
                type={campo.secreto ? "password" : "text"}
                required
                autoComplete={campo.secreto ? "new-password" : "off"}
                spellCheck={false}
                className="font-mono"
              />
            </Campo>
          ))}
        </div>
        <div>
          <BotonEnviar disabled={pendiente}>
            {pendiente ? "Guardando…" : "Guardar credenciales nuevas"}
          </BotonEnviar>
        </div>
      </form>
    </details>
  );
}
