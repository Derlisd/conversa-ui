"use client";

import { Eraser } from "lucide-react";
import { useRef, useState } from "react";
import { Button, Nota } from "@/components/ui";
import { CodigoDePedido } from "@/componentes/borrado/codigo-de-pedido";
import { ConfirmarBorrado } from "@/componentes/borrado/confirmar-borrado";
import { RechazarPedido } from "@/componentes/borrado/rechazar-pedido";
import { NOMBRE_ORIGEN, textoDeFalta } from "@/lib/borrado";
import type { BorradoBandeja } from "@/lib/bandeja/borrado";
import { pedir } from "@/lib/bandeja/cliente";
import { ErrorBandeja, mensajeDeError } from "@/lib/bandeja/errores";
import { formatearFecha } from "@/lib/formato";
import { useVolverFoco } from "./volver-foco";

const ADELANTADO = "Otra persona ya lo resolvió o lo está confirmando ahora. Desde acá no se borró ni se cambió nada: cerrá y mirá cómo quedó.";

/** En el panel del cliente: el pedido de borrado abierto, o la salida para borrar sus datos sin que lo haya pedido. */
export function BorradoDeCliente({ borrado, nombre }: { borrado: BorradoBandeja; nombre: string }) {
  const { contactoId, datos, error, aviso } = borrado;
  // Sobre qué pedido actúa se fija al abrir: con la pestaña vieja, el 409 del servidor impide borrar lo que otra persona ya rechazó.
  const [dialogo, setDialogo] = useState<{ cual: "confirmar" | "rechazar"; pedidoId: string | null } | null>(null);
  const [adelantado, setAdelantado] = useState(false);
  const [apertura, setApertura] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const enVuelo = useRef(false);
  const raiz = useRef<HTMLDivElement>(null);
  const foco = useVolverFoco(() => raiz.current?.parentElement?.querySelector("h2")?.focus());
  if (!contactoId) return null;
  const pedido = datos?.pedido ?? null;

  const abrir = (cual: "confirmar" | "rechazar", desde: HTMLElement) => {
    foco.anotar(desde);
    setFallo(null);
    setAdelantado(false);
    setApertura((n) => n + 1);
    setDialogo({ cual, pedidoId: pedido?.id ?? null });
  };

  async function mandar(hacer: () => Promise<{ texto: string; borro: boolean }>) {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setEnviando(true);
    setFallo(null);
    try {
      const { texto, borro } = await hacer();
      setDialogo(null);
      borrado.hecho(texto, borro);
    } catch (e) {
      const conflicto = e instanceof ErrorBandeja && e.status === 409;
      setFallo(conflicto ? ADELANTADO : mensajeDeError(e));
      setAdelantado(conflicto);
      if (conflicto) borrado.recargar();
    } finally {
      enVuelo.current = false;
      setEnviando(false);
    }
  }

  const confirmar = () =>
    void mandar(async () => {
      const ruta = dialogo?.pedidoId ? `borrado/pedidos/${dialogo.pedidoId}/confirmar` : `borrado/contactos/${contactoId}`;
      await pedir(ruta, { metodo: "POST", cuerpo: { confirmacion: "BORRAR" }, propia: true });
      return { texto: "Sus datos se están borrando.", borro: true };
    });
  const rechazar = (motivo: string) =>
    void mandar(async () => {
      const r = await pedir<{ aviso_enviado?: boolean }>(`borrado/pedidos/${dialogo!.pedidoId}/rechazar`, { metodo: "POST", cuerpo: { motivo }, propia: true });
      return {
        texto: r.aviso_enviado === false ? "Rechazamos el pedido, pero no pudimos avisarle a la persona. Respondele vos con el código del pedido." : "Rechazamos el pedido y le avisamos a la persona.",
        borro: false,
      };
    });

  const falta = pedido?.estado === "EN_PROCESO" ? textoDeFalta(pedido) : null;
  return (
    <div ref={raiz} className="flex flex-col gap-2 text-sm empty:hidden">
      {aviso && (
        <p role="status" className="rounded-xl bg-ok-soft px-3 py-2 text-ok-ink">
          {aviso}
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bad-soft px-3 py-2 text-bad-ink">
          <p>No pudimos ver si pidió borrar sus datos.</p>
          <Button type="button" variant="ghost" size="sm" onClick={borrado.recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {pedido && (
        <section aria-label="Pedido de borrado de datos" className="flex flex-col gap-2">
          <Nota tono={pedido.estado === "PENDIENTE" ? "warn" : "info"}>
            <strong className="block">{pedido.estado === "PENDIENTE" ? "Pidió que se borren sus datos" : "Se están borrando sus datos"}</strong>
            {falta ?? `${NOMBRE_ORIGEN[pedido.origen]} el ${formatearFecha(pedido.recibido_en)}.`}
          </Nota>
          <CodigoDePedido codigo={pedido.codigo} />
          {pedido.estado === "PENDIENTE" && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="destructive" size="sm" onClick={(e) => abrir("confirmar", e.currentTarget)}>
                Confirmar y borrar
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={(e) => abrir("rechazar", e.currentTarget)}>
                Rechazar
              </Button>
            </div>
          )}
        </section>
      )}
      {datos && !pedido && !datos.borrado_en && (
        <Button type="button" variant="ghost" size="sm" className="self-center text-bad-ink" onClick={(e) => abrir("confirmar", e.currentTarget)}>
          <Eraser aria-hidden />
          Borrar los datos de esta persona
        </Button>
      )}
      <ConfirmarBorrado
        key={`confirmar-${apertura}`}
        abierto={dialogo?.cual === "confirmar"}
        nombre={nombre}
        alcance={datos?.alcance}
        enviando={enviando}
        error={fallo}
        bloqueado={adelantado}
        onConfirmar={confirmar}
        onCerrar={() => setDialogo(null)}
        alCerrarFoco={foco.alCerrar}
      />
      <RechazarPedido
        key={`rechazar-${apertura}`}
        abierto={dialogo?.cual === "rechazar"}
        nombre={nombre}
        enviando={enviando}
        error={fallo}
        bloqueado={adelantado}
        onRechazar={rechazar}
        onCerrar={() => setDialogo(null)}
        alCerrarFoco={foco.alCerrar}
      />
    </div>
  );
}
