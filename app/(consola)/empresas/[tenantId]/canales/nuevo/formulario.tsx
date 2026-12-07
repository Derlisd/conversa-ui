"use client";

import { useActionState, useState } from "react";
import { AltaWhatsapp } from "./alta-whatsapp";
import { altaCanal, type EstadoAlta } from "../acciones";
import { CAMPOS, ETIQUETA_TIPO, PROVEEDORES_POR_TIPO, TIPOS, esProveedor, esTipo, type Proveedor, type Tipo } from "../campos";
import estilos from "../../../empresas.module.css";

/**
 * El formulario sólo ofrece combinaciones tipo/proveedor posibles, pero la acción las valida igual
 * (un formulario viejo o alterado no es de fiar). Las credenciales nunca se rellenan, ni tras un
 * error: no vuelven del servidor. El verify token NO se pide ni se muestra acá: lo genera la API y
 * se lee después, con su botón, en la lista de canales.
 */
export function FormularioCanal({ tenantId }: { tenantId: string }) {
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

  // WhatsApp por Meta tiene su alta guiada (con comprobación en Meta); el resto, el formulario de credenciales.
  const conGuia = tipo === "WHATSAPP" && proveedor === "META_CLOUD";

  return (
    <>
      <div className={estilos.formulario}>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="tipo">
          Tipo
        </label>
        <select id="tipo" name="tipo" value={tipo} onChange={(e) => cambiarTipo(e.target.value as Tipo)} className={estilos.entrada}>
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {ETIQUETA_TIPO[t]}
            </option>
          ))}
        </select>
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="proveedor">
          Proveedor
        </label>
        <select id="proveedor" name="proveedor" value={proveedor} onChange={(e) => setProveedor(e.target.value as Proveedor)} className={`${estilos.entrada} ${estilos.datos}`}>
          {PROVEEDORES_POR_TIPO[tipo].map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        {proveedor === "EVOLUTION_BAILEYS" ? (
          <p className={estilos.ayuda}>Este proveedor nunca envía solo: cada mensaje lo manda una persona.</p>
        ) : null}
      </div>
      </div>
      {conGuia ? (
        <AltaWhatsapp tenantId={tenantId} />
      ) : (
    <form action={accion} className={estilos.formulario}>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      <input type="hidden" name="tenant_id" value={tenantId} />
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="proveedor" value={proveedor} />
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="identificador">
          Identificador
        </label>
        <input id="identificador" name="identificador" required autoComplete="off" spellCheck={false} defaultValue={estado.valores?.identificador ?? ""} className={`${estilos.entrada} ${estilos.datos}`} />
        <p className={estilos.ayuda}>Cómo se reconoce el canal: por ejemplo, el número de WhatsApp.</p>
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="identificador_externo">
          Identificador externo{proveedor === "META_CLOUD" ? "" : " (opcional)"}
        </label>
        <input
          id="identificador_externo"
          name="identificador_externo"
          required={proveedor === "META_CLOUD"}
          autoComplete="off"
          spellCheck={false}
          defaultValue={estado.valores?.identificador_externo ?? ""}
          aria-describedby="ayuda-externo"
          className={`${estilos.entrada} ${estilos.datos}`}
        />
        <p id="ayuda-externo" className={estilos.ayuda}>
          El id con que el proveedor rutea los mensajes que entran (el phone_number_id de Meta). No puede repetirse en ninguna empresa.
        </p>
      </div>
      {CAMPOS[proveedor].map((campo) => (
        <div className={estilos.campo} key={`${proveedor}-${campo.clave}`}>
          <label className={estilos.etiqueta} htmlFor={`cred_${campo.clave}`}>
            {campo.etiqueta}
          </label>
          <input
            id={`cred_${campo.clave}`}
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
        {pendiente ? "Dando de alta…" : "Dar de alta el canal"}
      </button>
    </form>
      )}
    </>
  );
}
