"use client";

import { useEffect, useRef } from "react";
import estilos from "./secreto-una-vez.module.css";

/**
 * El único momento en que un secreto existe para mostrarse (una llave de API recién creada, el secreto de firma de un
 * endpoint recién registrado). El valor llega por props desde el resultado de la Server Action y no se escribe en la URL ni en
 * `localStorage`. "Ya la guardé" lo saca: quien lo monta resetea el estado de la acción (un `key` nuevo), así que ni siquiera
 * queda vivo en la memoria de la pantalla. Recargar también lo saca, y no hay forma de volver a verlo (la API no lo conserva).
 *
 * Lector de pantalla: se anuncia el EVENTO (`role="status"`), no el valor, para que el secreto no se lea en voz alta en una
 * oficina compartida; el foco pasa al campo que lo contiene, que se nombra sin repetirlo.
 *
 * **Límite conocido, a propósito: sin JavaScript** "Ya la guardé" no hace nada, y recargar reenvía el formulario y crea OTRA
 * llave. Las alternativas son perder la muestra única (el secreto sólo existe en la respuesta al POST) o montar un almacén de un
 * uso en el servidor; las dos cuestan más que el problema: una llave de más se ve en la lista y se revoca.
 */
export function SecretoUnaVez({ titulo, valor, aviso, alCerrar }: { titulo: string; valor: string; aviso: string; alCerrar: () => void }) {
  const campo = useRef<HTMLElement>(null);
  useEffect(() => campo.current?.focus(), []);
  return (
    <section aria-label={titulo} className={estilos.caja}>
      <h2 className={estilos.titulo}>{titulo}</h2>
      <p role="status" className={estilos.aviso}>
        {aviso} Está en el campo de abajo y se muestra una sola vez.
      </p>
      <code ref={campo} tabIndex={-1} aria-label="Secreto, visible una sola vez" className={estilos.valor} data-secreto>
        {valor}
      </code>
      <button type="button" onClick={alCerrar} className={estilos.cerrar}>
        Ya la guardé
      </button>
    </section>
  );
}
