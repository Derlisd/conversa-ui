import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Nota } from "@/components/ui";
import { leerPedidoDeBorrado, type EstadoBorrado } from "@/lib/borrado-publico";
import { MarcoPublico } from "../marco";

export const metadata: Metadata = {
  title: "Tu pedido de borrado — Novasis Conecta",
  // El código va en la dirección: que no quede en un buscador ni viaje a otro sitio.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const TEXTOS: Record<EstadoBorrado, { tono: "ok" | "warn" | "bad"; titulo: string; detalle: string }> = {
  PENDIENTE: { tono: "warn", titulo: "Recibimos tu pedido", detalle: "La empresa tiene que confirmarlo. Todavía no se borró nada." },
  EN_PROCESO: { tono: "warn", titulo: "Estamos borrando tus datos", detalle: "La empresa confirmó tu pedido. Falta terminar de borrar algunas copias." },
  COMPLETA: { tono: "ok", titulo: "Tus datos se borraron", detalle: "Se borró lo que estaba guardado de tu conversación. Las compras que hayas hecho siguen en el sistema de ventas de la empresa." },
  RECHAZADA: { tono: "bad", titulo: "La empresa no aceptó el pedido", detalle: "Si creés que es un error, escribile por el mismo chat." },
};

const fecha = (iso: string) => new Intl.DateTimeFormat("es-PY", { dateStyle: "long", timeZone: "America/Asuncion" }).format(new Date(iso));

async function Estado({ params }: { params: Promise<{ codigo: string }> }) {
  await connection();
  const { codigo } = await params;
  let pedido;
  try {
    pedido = await leerPedidoDeBorrado(codigo);
  } catch {
    return <Nota tono="bad">No pudimos ver tu pedido ahora. Probá de nuevo en unos minutos.</Nota>;
  }
  if (!pedido) return <p>No encontramos ese pedido. Revisá que el enlace esté completo, tal como te llegó por el chat.</p>;
  const t = TEXTOS[pedido.estado];
  return (
    <>
      <Nota tono={t.tono}>
        <strong className="block">{t.titulo}</strong>
        {pedido.estado === "RECHAZADA" && pedido.motivo ? <span className="block">{pedido.motivo}</span> : null}
        {t.detalle}
      </Nota>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
        <dt className="text-muted-foreground">Recibido</dt>
        <dd>{fecha(pedido.recibido_en)}</dd>
        {pedido.completado_en ? (
          <>
            <dt className="text-muted-foreground">Terminado</dt>
            <dd>{fecha(pedido.completado_en)}</dd>
          </>
        ) : null}
      </dl>
    </>
  );
}

export default function PedidoDeBorrado({ params }: PageProps<"/borrar-datos/[codigo]">) {
  return (
    <MarcoPublico titulo="Tu pedido de borrado">
      <Suspense fallback={<p className="text-muted-foreground">Buscando tu pedido…</p>}>
        <Estado params={params} />
      </Suspense>
      <p>
        <Link href="/borrar-datos" className="font-medium text-primary underline underline-offset-4">
          Qué se borra y cómo se pide
        </Link>
      </p>
    </MarcoPublico>
  );
}
