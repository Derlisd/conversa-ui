"use client";

import { RefreshCw } from "lucide-react";
import { useContext, useRef, useState } from "react";
import { Button, cn, DialogoConfirmar, EmptyState, Etiqueta, Skeleton } from "@/components/ui";
import type { BorradoBandeja } from "@/lib/bandeja/borrado";
import { pedir } from "@/lib/bandeja/cliente";
import { nombreDeCanalCorto } from "@/lib/canal";
import { DATOS_BORRADOS, datosBorrados, nombreDeConversacion, usuarioDeRed } from "@/lib/contacto";
import { mensajeDeError } from "@/lib/bandeja/errores";
import type { Panel } from "@/lib/bandeja/panel";
import { aTarjeta, TITULOS_TARJETA, type DatosTarjeta, type LineaTarjeta } from "@/lib/bandeja/tarjetas";
import type { DetalleConversacion, TarjetaLeida } from "@/lib/bandeja/tipos";
import { EnCaida } from "./caida";
import { AvisoSesion } from "./aviso-sesion";
import { BorradoDeCliente } from "./borrado-cliente";
import { useVolverFoco } from "./volver-foco";

type Props = {
  /** `null` mientras llega. */
  detalle: DetalleConversacion | null;
  soloLectura: boolean;
  panel: Panel;
  /** Solo para quien puede decidir un borrado (ADMIN). */
  borrado?: BorradoBandeja;
};

function Cargando() {
  return (
    <div role="status" aria-label="Cargando datos del cliente" className="flex flex-col gap-3">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
    </div>
  );
}

function Cabecera({ detalle, yaBorrada }: { detalle: DetalleConversacion; yaBorrada: boolean }) {
  const { contacto, etiquetas, resultado_cierre: resultado } = detalle;
  const telefono = contacto.telefono_e164;
  const usuario = usuarioDeRed(contacto);
  const tipo = detalle.canal?.tipo;
  const borrada = contacto.borrado ?? (yaBorrada || datosBorrados(detalle));
  return (
    <div className="flex flex-col gap-1 border-b border-line pb-3">
      <h2 tabIndex={-1} className="text-[15px] font-bold break-words outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{borrada ? DATOS_BORRADOS : nombreDeConversacion(detalle)}</h2>
      {borrada && <p className="text-xs text-muted-foreground">Las conversaciones quedan sin contenido, para que los informes sigan cuadrando.</p>}
      {!borrada && usuario && <p className="text-xs break-words text-muted-foreground">{usuario}</p>}
      {!borrada && !telefono && (tipo === "INSTAGRAM" || tipo === "MESSENGER") && (
        <p className="text-xs text-muted-foreground">{nombreDeCanalCorto(tipo)} no da el teléfono: no se puede llamar ni buscar al cliente por su número.</p>
      )}
      {!borrada && telefono && (
        <a href={`tel:${telefono}`} className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline pointer-coarse:py-1">
          {telefono}
        </a>
      )}
      {(etiquetas.length > 0 || resultado) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {etiquetas.map((e) => (
            <Etiqueta key={e.id} tono="neutro">
              {e.nombre}
            </Etiqueta>
          ))}
          {resultado && <Etiqueta tono="info">Cerrada como: {resultado.nombre}</Etiqueta>}
        </div>
      )}
    </div>
  );
}

type TarjetaProps = { datos: DatosTarjeta; onCancelar?: (linea: LineaTarjeta, desde: HTMLElement) => void };

/** El único dibujo de una tarjeta: todo lo que cambia entre tipos ya viene resuelto en los datos. */
function Contenido({ datos: { chips, lineas }, onCancelar }: TarjetaProps) {
  return (
    <>
      {chips && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <Etiqueta key={c.texto} tono={c.tono}>
              {c.texto}
            </Etiqueta>
          ))}
        </div>
      )}
      {lineas.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          {lineas.map((l, i) => (
            <li key={l.id ?? i} className="flex flex-wrap items-baseline justify-between gap-x-2">
              {l.href ? (
                <a href={l.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline pointer-coarse:py-1">
                  {l.texto}
                </a>
              ) : (
                <span className="min-w-0 break-words">{l.texto}</span>
              )}
              {l.valor && <span className="ml-auto text-right font-medium text-ink">{l.valor}</span>}
              {l.cancelable && onCancelar && (
                <Button type="button" variant="ghost" size="sm" className="-ml-2 h-auto basis-full justify-start px-2 py-1 text-xs text-primary" aria-label={`Cancelar el seguimiento: ${l.texto}`} onClick={(e) => onCancelar(l, e.currentTarget)}>
                  Cancelar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Tarjeta({ tarjeta, panel, onCancelar }: { tarjeta: TarjetaLeida; panel: Panel; onCancelar?: TarjetaProps["onCancelar"] }) {
  const datos = aTarjeta(tarjeta);
  const caida = "error" in tarjeta;
  if (!datos && !caida) return null;
  const titulo = TITULOS_TARJETA[tarjeta.tipo];
  return (
    <section aria-label={titulo} className="flex flex-col gap-1.5 rounded-xl border border-line px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold">{titulo}</h3>
        {datos?.total && <span className="text-xs font-medium tabular-nums">{datos.total}</span>}
        {datos?.estado && <Etiqueta tono={datos.estado.tono}>{datos.estado.texto}</Etiqueta>}
      </div>
      {datos ? (
        <Contenido datos={datos} onCancelar={onCancelar} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>No disponible ahora</p>
          <Button type="button" variant="outline" size="sm" disabled={panel.cargando} onClick={panel.actualizar}>
            Reintentar
          </Button>
        </div>
      )}
    </section>
  );
}

/** El panel del cliente. Los datos viven arriba (`usePanel`): se puede dibujar en la columna y en el cajón sin pedir dos veces. */
export function PanelCliente({ detalle, soloLectura, panel, borrado }: Props) {
  const [cancelar, setCancelar] = useState<LineaTarjeta | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enVuelo = useRef(false);
  const { tarjetas } = panel;
  const enCaida = useContext(EnCaida) && Boolean(panel.caida);
  const puedeCancelar = !soloLectura && Boolean(detalle?.permisos.puede_escribir);

  const raiz = useRef<HTMLDivElement>(null);
  // Al encabezado de la conversación; en el cajón (que no deja salir el foco), al del propio panel.
  const foco = useVolverFoco(() => {
    const propio = raiz.current?.querySelector("h2");
    (raiz.current?.closest("[role=dialog]") ? propio : (document.querySelector<HTMLElement>("[data-conversacion] h2") ?? propio))?.focus();
  });

  async function confirmar() {
    if (enVuelo.current || !cancelar) return;
    enVuelo.current = true;
    setEnviando(true);
    setError(null);
    try {
      await pedir(`conversaciones/${panel.id}/seguimientos/${cancelar.id}/cancelar`, { metodo: "POST" });
      setCancelar(null);
      panel.recargar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      enVuelo.current = false;
      setEnviando(false);
    }
  }

  const visibles = tarjetas?.filter((t) => "error" in t || aTarjeta(t));
  return (
    <div ref={raiz} className="flex shrink-0 flex-col gap-3 text-ink">
      {detalle && <Cabecera detalle={detalle} yaBorrada={Boolean(borrado?.datos?.borrado_en)} />}
      {/* Con un pedido abierto va arriba; si no, la salida para borrar queda al final. La misma `key` en los dos lugares: al cambiar
          de sitio no se vuelve a montar, y el diálogo abierto (con lo que haya contestado el servidor) no se pierde. */}
      {detalle && borrado?.datos?.pedido && <BorradoDeCliente key="borrado" borrado={borrado} nombre={nombreDeConversacion(detalle)} />}
      {panel.sesionVencida && <AvisoSesion onReintentar={panel.recargar} />}
      {panel.error && !panel.sesionVencida && !enCaida && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad-ink">
          <p>{panel.error}</p>
          <Button type="button" variant="ghost" size="sm" onClick={panel.recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {!tarjetas && (panel.cargando || enCaida) && <Cargando />}
      {visibles?.map((t) => (
        <Tarjeta
          key={t.tipo}
          tarjeta={t}
          panel={panel}
          onCancelar={
            puedeCancelar
              ? (linea, desde) => {
                  foco.anotar(desde);
                  setError(null);
                  setCancelar(linea);
                }
              : undefined
          }
        />
      ))}
      {visibles && !visibles.length && <EmptyState titulo="Todavía no hay más datos" descripcion="Acá aparece lo que se vaya sabiendo de este cliente." className="py-6" />}
      {tarjetas && (
        <Button type="button" variant="ghost" size="sm" className="self-center text-muted-foreground" disabled={panel.cargando} onClick={panel.actualizar}>
          <RefreshCw aria-hidden className={cn(panel.cargando && "animate-spin")} />
          Actualizar
        </Button>
      )}
      {detalle && borrado && !borrado.datos?.pedido && <BorradoDeCliente key="borrado" borrado={borrado} nombre={nombreDeConversacion(detalle)} />}
      <DialogoConfirmar
        alCerrarFoco={foco.alCerrar}
        abierto={cancelar !== null}
        titulo="Cancelar el seguimiento"
        mensaje={`«${cancelar?.texto ?? ""}» no se le va a mandar a este cliente.`}
        textoConfirmar="Cancelar seguimiento"
        destructivo
        enviando={enviando}
        error={error}
        onConfirmar={() => void confirmar()}
        onCerrar={() => setCancelar(null)}
      />
    </div>
  );
}
