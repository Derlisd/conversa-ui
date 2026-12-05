"use client";

import { useActionState, useEffect, useRef } from "react";
import type { EstadoAccion } from "@/lib/formulario";
import { BotonEnvio } from "./boton-envio";
import { marcarAccion, soltarAccion } from "./foco-tras-accion";
import estilos from "./confirmar-accion.module.css";

/**
 * Una acción que no se deshace (quitar, revocar) detrás de una confirmación que NOMBRA lo que cambia: un "¿estás seguro?" que
 * no dice la consecuencia sólo agrega un clic. Es un `<details>`: abre sin JavaScript, y el envío sigue siendo un `<form
 * action>` con la Server Action (llega bound desde la página, y pasada por `useActionState` como en los demás formularios), o
 * sea que degrada a un POST real. Volver a tocar el resumen cancela.
 *
 * **Dice cómo salió, en la ficha.** Si la acción falla (un 429, un 500) el motivo aparece acá, en un `role="alert"`; sin eso la
 * persona veía la pantalla cruda de Next. Si sale bien, el resultado va en un `role="status"` (que aparece con el mensaje: una región vacía por ficha ensuciaría el árbol de accesibilidad de toda la lista): después de revocar o quitar el
 * foco se cae a `<body>` y nada lo anunciaba.
 *
 * La acción que llega es `(id) => Promise<EstadoAccion>` ya con el id bound: React le pasa además el estado previo y el `FormData`,
 * que no usa (no hay campos: el id no viaja del navegador).
 *
 * `terminada`: la ficha sigue en la lista tras la acción (una llave revocada queda a la vista, marcada). Se sigue montando
 * este componente, SIN el botón, para que el mensaje del resultado no se desmonte con él. Una ficha que desaparece de la lista
 * (un host, un webhook) no puede anunciar desde adentro: lo anuncia una región viva de la página (ver `hosts/page.tsx`).
 */
export function ConfirmarAccion({
  etiqueta,
  consecuencia,
  confirmar,
  enCurso,
  accion,
  terminada = false,
}: {
  etiqueta: string;
  consecuencia: string;
  confirmar: string;
  enCurso: string;
  accion: (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;
  terminada?: boolean;
}) {
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(accion, {});
  const alerta = useRef<HTMLParagraphElement>(null);
  const resultado = useRef<HTMLParagraphElement>(null);
  const enfocado = useRef<EstadoAccion | null>(null);
  // El foco va a lo que se anuncia (ver `foco-tras-accion.tsx`). Un error: acá, en la ficha, que sobrevive a una acción fallida.
  // Un resultado bueno: acá sólo si la ficha sigue (`terminada`); si desaparece, lo recibe la región de la página.
  useEffect(() => {
    if (enfocado.current === estado) return;
    if (estado.error) {
      enfocado.current = estado;
      soltarAccion();
      alerta.current?.focus();
    } else if (estado.hecho && terminada) {
      enfocado.current = estado;
      soltarAccion();
      resultado.current?.focus();
    }
  }, [estado, terminada]);
  return (
    <div>
      {estado.error ? (
        <p ref={alerta} tabIndex={-1} role="alert" className={estilos.resultado}>
          {estado.error}
        </p>
      ) : null}
      {estado.hecho ? (
        <p ref={resultado} tabIndex={-1} role="status" className={`${estilos.resultado} ${estilos.bien}`}>
          {estado.hecho}
        </p>
      ) : null}
      {terminada ? null : (
        <details className={estilos.confirmar}>
          <summary>{etiqueta}</summary>
          <form action={enviar} onSubmit={() => marcarAccion()}>
            <p className={estilos.consecuencia}>{consecuencia}</p>
            <BotonEnvio enCurso={enCurso} className={estilos.confirma}>
              {confirmar}
            </BotonEnvio>
          </form>
        </details>
      )}
    </div>
  );
}
