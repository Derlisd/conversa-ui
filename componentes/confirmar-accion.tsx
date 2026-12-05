"use client";

import { BotonEnvio } from "./boton-envio";
import estilos from "./confirmar-accion.module.css";

/**
 * Una acción que no se deshace (quitar, revocar) detrás de una confirmación que NOMBRA lo que cambia: un "¿estás seguro?" que
 * no dice la consecuencia sólo agrega un clic. Es un `<details>`: abre sin JavaScript, y el envío sigue siendo un `<form
 * action>` con la Server Action directa (llega bound desde la página), o sea que degrada a un POST real. Volver a tocar el
 * resumen cancela.
 */
export function ConfirmarAccion({ etiqueta, consecuencia, confirmar, enCurso, accion }: { etiqueta: string; consecuencia: string; confirmar: string; enCurso: string; accion: () => Promise<void> }) {
  return (
    <details className={estilos.confirmar}>
      <summary>{etiqueta}</summary>
      <form action={accion}>
        <p className={estilos.consecuencia}>{consecuencia}</p>
        <BotonEnvio enCurso={enCurso} className={estilos.confirma}>
          {confirmar}
        </BotonEnvio>
      </form>
    </details>
  );
}
