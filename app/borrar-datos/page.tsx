import type { Metadata } from "next";
import { MarcoPublico } from "./marco";

export const metadata: Metadata = {
  title: "Borrar mis datos — Novasis Conecta",
  description: "Cómo pedir que se borren los datos de tus conversaciones con una empresa que usa Novasis Conecta.",
};

const subtitulo = "mb-2 font-display text-lg font-semibold text-ink";
const lista = "list-disc space-y-1 pl-5";

export default function BorrarDatos() {
  return (
    <MarcoPublico titulo="Cómo pedir que se borren tus datos">
      <p>
        Varias empresas usan Novasis Conecta para atender a sus clientes por WhatsApp, Instagram, Messenger y otros canales. Si le escribiste a una de
        ellas, podés pedir que se borre lo que quedó guardado de esa conversación.
      </p>
      <section>
        <h2 className={subtitulo}>Cómo se pide</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Abrí el chat donde hablaste con la empresa.</li>
          <li>
            Escribí solo esto: <strong>borrar mis datos</strong>
          </li>
          <li>Si el canal lo permite, te llega una respuesta con un código y un enlace para ver cómo va tu pedido. Guardalos.</li>
        </ol>
        <p className="mt-2">Si no te llega ninguna respuesta, preguntale a la empresa por el mismo chat cómo va tu pedido.</p>
        <p className="mt-2 text-muted-foreground">Hay que escribir desde la misma cuenta o el mismo número: así se sabe que el pedido es tuyo. Si hablaste con varias empresas, pedíselo a cada una.</p>
      </section>
      <section>
        <h2 className={subtitulo}>Qué se borra</h2>
        <ul className={lista}>
          <li>Los mensajes, las fotos, los audios y los archivos de la conversación.</li>
          <li>Tu nombre, tu usuario o número y tu email.</li>
          <li>Los resúmenes y las notas que se hicieron sobre lo que conversaste.</li>
        </ul>
      </section>
      <section>
        <h2 className={subtitulo}>Qué no se borra</h2>
        <ul className={lista}>
          <li>Las compras que ya hiciste: la empresa las guarda en su sistema de ventas.</li>
          <li>Lo que quedó en tu propio teléfono o en la aplicación que usaste. Eso lo borrás vos desde ahí.</li>
        </ul>
      </section>
      <section>
        <h2 className={subtitulo}>Qué pasa después</h2>
        <p>Una persona de la empresa confirma el pedido y los datos se borran. No se pueden recuperar. Si más adelante volvés a escribir, empieza una conversación nueva.</p>
      </section>
    </MarcoPublico>
  );
}
