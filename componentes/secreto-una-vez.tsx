"use client";

import estilos from "./secreto-una-vez.module.css";

/**
 * El único momento en que un secreto existe para mostrarse (una llave de API recién creada, el secreto de firma de un
 * endpoint recién registrado). El valor llega por props desde el resultado de la Server Action y vive sólo en la memoria de
 * esta pantalla: no se escribe en la URL, en `localStorage` ni en ningún lado. "Ya la guardé" lo saca de pantalla; recargar
 * también, y no hay forma de volver a verlo (la API no lo conserva).
 */
export function SecretoUnaVez({ titulo, valor, aviso, alCerrar }: { titulo: string; valor: string; aviso: string; alCerrar: () => void }) {
  return (
    <section role="status" aria-label={titulo} className={estilos.caja}>
      <h2 className={estilos.titulo}>{titulo}</h2>
      <p className={estilos.aviso}>{aviso}</p>
      <code className={estilos.valor} data-secreto>
        {valor}
      </code>
      <button type="button" onClick={alCerrar} className={estilos.cerrar}>
        Ya la guardé
      </button>
    </section>
  );
}
