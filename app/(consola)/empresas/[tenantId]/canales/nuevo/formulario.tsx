"use client";

import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Radio } from "lucide-react";
import { BotonEnviar, Button, Campo, Input, Nota, PaginaFormulario, SeccionFormulario, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useRemontarAlOcultarse } from "@/components/ui";
import { nombreDeCanal } from "@/lib/alertas";
import { AltaWhatsapp } from "./alta-whatsapp";
import { altaCanal, type EstadoAlta } from "../acciones";
import { CAMPOS, ETIQUETA_TIPO, PROVEEDORES_POR_TIPO, TIPOS, esProveedor, esTipo, type Proveedor, type Tipo } from "../campos";

/**
 * El formulario sólo ofrece combinaciones tipo/proveedor posibles, pero la acción las valida igual
 * (un formulario viejo o alterado no es de fiar). Las credenciales nunca se rellenan, ni tras un
 * error: no vuelven del servidor. El verify token NO se pide ni se muestra acá: lo genera la API y
 * se lee después, con su botón, en la lista de canales.
 */
export function FormularioCanal({ tenantId, nombreEmpresa, slug, ruc }: { tenantId: string; nombreEmpresa: string; slug: string; ruc: string | null }) {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<EstadoAlta, FormData>(altaCanal, {});
  const [tipo, setTipo] = useState<Tipo>(esTipo(estado.valores?.tipo ?? "") ? (estado.valores!.tipo as Tipo) : "WHATSAPP");
  const [proveedor, setProveedor] = useState<Proveedor>(() => {
    const previo = estado.valores?.proveedor ?? "";
    return esProveedor(previo) ? previo : "META_CLOUD";
  });

  function cambiarTipo(nuevo: Tipo) {
    setTipo(nuevo);
    if (!PROVEEDORES_POR_TIPO[nuevo].includes(proveedor)) setProveedor(PROVEEDORES_POR_TIPO[nuevo][0]);
  }

  // Al salir de la pantalla (Activity) se remontan los formularios: las credenciales tipeadas no quedan en el DOM oculto.
  const ronda = useRemontarAlOcultarse();
  const volver = () => router.push(`/empresas/${tenantId}/canales`);
  // WhatsApp por Meta tiene su alta guiada (con comprobación en Meta); el resto, el formulario de credenciales.
  const conGuia = tipo === "WHATSAPP" && proveedor === "META_CLOUD";

  return (
    <PaginaFormulario
      eyebrow="Canales"
      titulo="Dar de alta un canal"
      descripcion={
        <>
          en <b>{nombreEmpresa}</b>
            <IdentidadEmpresa slug={slug} ruc={ruc} />
        </>
      }
      etiquetaVolver="Volver a Canales"
      onVolver={volver}
    >
      <SeccionFormulario titulo="Canal" icono={<Radio aria-hidden />}>
        <Campo etiqueta="Tipo">
          <Select value={tipo} onValueChange={(v) => cambiarTipo(v as Tipo)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIPOS.map((t) => (
                <SelectItem key={t} value={t}>
                  {ETIQUETA_TIPO[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo etiqueta="Proveedor" ayuda={proveedor === "EVOLUTION_BAILEYS" ? "Este proveedor nunca envía solo: cada mensaje lo manda una persona." : undefined}>
          <Select value={proveedor} onValueChange={(v) => setProveedor(v as Proveedor)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROVEEDORES_POR_TIPO[tipo].map((p) => (
                <SelectItem key={p} value={p}>
                  {nombreDeCanal(tipo, p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
      </SeccionFormulario>
      {conGuia ? (
        <AltaWhatsapp key={ronda} tenantId={tenantId} onCancelar={volver} />
      ) : (
        <form key={ronda} action={accion} className="flex flex-col gap-4">
          {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
          <input type="hidden" name="tenant_id" value={tenantId} />
          <input type="hidden" name="tipo" value={tipo} />
          <input type="hidden" name="proveedor" value={proveedor} />
          <SeccionFormulario titulo="Identificación">
            <Campo etiqueta="Identificador" requerido ayuda="Cómo se reconoce el canal: por ejemplo, el número de WhatsApp.">
              <Input name="identificador" required autoComplete="off" spellCheck={false} defaultValue={estado.valores?.identificador ?? ""} className="font-mono" />
            </Campo>
            <Campo
              etiqueta={`Identificador externo${proveedor === "META_CLOUD" ? "" : " (opcional)"}`}
              requerido={proveedor === "META_CLOUD"}
              ayuda="El id con que el proveedor rutea los mensajes que entran (el phone_number_id de Meta). No puede repetirse en ninguna empresa."
            >
              <Input
                name="identificador_externo"
                required={proveedor === "META_CLOUD"}
                autoComplete="off"
                spellCheck={false}
                defaultValue={estado.valores?.identificador_externo ?? ""}
                className="font-mono"
              />
            </Campo>
          </SeccionFormulario>
          <SeccionFormulario titulo="Credenciales">
            {CAMPOS[proveedor].map((campo) => (
              <Campo etiqueta={campo.etiqueta} requerido key={`${proveedor}-${campo.clave}`}>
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
          </SeccionFormulario>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={volver}>
              Cancelar
            </Button>
            <BotonEnviar disabled={pendiente}>
              {pendiente ? "Dando de alta…" : "Dar de alta el canal"}
            </BotonEnviar>
          </div>
        </form>
      )}
    </PaginaFormulario>
  );
}
