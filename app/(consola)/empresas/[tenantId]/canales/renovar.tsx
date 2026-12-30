"use client";

import { useActionState } from "react";
import { ChevronRight } from "lucide-react";
import { BotonEnviar, Campo, Input, Nota, useRemontarAlOcultarse } from "@/components/ui";
import { GuiaDeMeta } from "@/componentes/guia-de-meta";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { confirmaAlGuardar, textoDeComprobacion } from "@/lib/confirma-al-guardar";
import { renovarCredenciales, type EstadoRenovar } from "./acciones";
import { CAMPOS, type Proveedor } from "./campos";

/**
 * Renovar credenciales: un form que MANDA y nunca rellena. La API no devuelve las credenciales, así que los campos arrancan vacíos y
 * el estado de la acción no lleva ningún valor. Si vuelve con error, lo escrito queda en el campo (`conservarLoEscrito`).
 *
 * En un canal de Meta la API comprueba las credenciales antes de guardarlas; en los demás solo las guarda, y la pantalla lo dice.
 */
export function RenovarCredenciales(props: { tenantId: string; canalId: string; proveedor: Proveedor }) {
  // Al salir de la pantalla (Activity) se remonta: lo tipeado no queda esperando en el DOM oculto ni reaparece con «Atrás».
  const ronda = useRemontarAlOcultarse();
  return <Renovar key={ronda} {...props} />;
}

function Renovar({ tenantId, canalId, proveedor }: { tenantId: string; canalId: string; proveedor: Proveedor }) {
  const [estado, accion, pendiente] = useActionState<EstadoRenovar, FormData>(renovarCredenciales, {});
  const confirma = confirmaAlGuardar(proveedor);

  return (
    <details className="group rounded-xl border border-line">
      <summary className="flex cursor-pointer items-center gap-1.5 px-3 py-2 text-sm font-medium text-ink select-none">
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        Renovar credenciales
      </summary>
      <form action={accion} {...conservarLoEscrito(Boolean(estado.error))} className="flex flex-col gap-3 border-t border-line p-3">
        <p className="text-xs text-muted-foreground">
          {confirma
            ? textoDeComprobacion(proveedor)
            : "Reemplaza todas las credenciales del canal: completá todos los campos. Lo anterior no se muestra ni se conserva."}
        </p>
        {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
        {proveedor === "META_CLOUD" && !estado.hecho ? <GuiaDeMeta key={estado.guia?.paso ?? "cerrada"} guia={estado.guia} /> : null}
        {estado.hecho ? (
          <div role="status">
            <Nota tono="ok">{confirma ? "Credenciales guardadas. Meta las aceptó." : "Credenciales guardadas. La consola no las probó contra el proveedor."}</Nota>
          </div>
        ) : null}
        {estado.avisos?.map((aviso) => <Nota tono="warn" key={aviso}>{aviso}</Nota>)}
        <input type="hidden" name="tenant_id" value={tenantId} />
        <input type="hidden" name="canal_id" value={canalId} />
        <input type="hidden" name="proveedor" value={proveedor} />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-3">
          {CAMPOS[proveedor].map((campo) => (
            <Campo
              etiqueta={campo.etiqueta}
              requerido={!campo.conservable}
              ayuda={campo.conservable ? "Dejalo vacío para conservar el actual." : undefined}
              key={campo.clave}
              id={`${canalId}-${campo.clave}`}
            >
              <Input
                name={`cred_${campo.clave}`}
                type={campo.secreto ? "password" : "text"}
                required={!campo.conservable}
                autoComplete={campo.secreto ? "new-password" : "off"}
                spellCheck={false}
                className="font-mono"
              />
            </Campo>
          ))}
        </div>
        <div>
          <BotonEnviar disabled={pendiente}>
            {pendiente ? (confirma ? "Comprobando…" : "Guardando…") : "Guardar credenciales nuevas"}
          </BotonEnviar>
        </div>
      </form>
    </details>
  );
}
