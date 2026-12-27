"use client";

import { CircleCheck, Tag, TriangleAlert, UserRoundPlus, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Nota } from "@/components/ui";
import { nombreDeContacto } from "@/lib/contacto";
import { pedir } from "@/lib/bandeja/cliente";
import { ErrorBandeja, mensajeDeError } from "@/lib/bandeja/errores";
import { TOPE_SELECCION, type useListaBandeja } from "@/lib/bandeja/lista";
import type { FilaBandeja } from "@/lib/bandeja/tipos";
import { AvisoSesion } from "./aviso-sesion";
import { Pulsador, SelectorEquipo, SelectorEtiquetas, SelectorPersona, SelectorResultado, type Opcion } from "./selectores";

type Accion = "asignar" | "etiquetar" | "resolver";
type ResultadoFila = { id: string; ok: boolean; codigo?: string; message?: string };
type Resumen = { hechas: number; fallidas: { id: string; nombre: string; motivo: string }[] };

/** Lo que se cuenta una vez y ya se ve al releer: la próxima confirmación va con lo nuevo. */
const CAMBIARON = ["MENSAJE_NUEVO", "CAMBIO_CONCURRENTE"];

const conversaciones = (n: number) => `${n} ${n === 1 ? "conversación" : "conversaciones"}`;

function titular({ hechas, fallidas }: Resumen) {
  const listas = hechas ? `${hechas} ${hechas === 1 ? "lista" : "listas"}` : "Ninguna cambió";
  return fallidas.length ? `${listas}, ${fallidas.length} sin cambios` : listas;
}

type Props = {
  lista: ReturnType<typeof useListaBandeja>;
  puedeAsignar: boolean;
  /** Después de cada pedido que llegó a la API. */
  onHecho(): void;
  /** Se soltó la selección a mano. */
  onSoltar(): void;
};

/** Al pie de la lista, para que aparecer no mueva las filas. */
export function BarraMasiva({ lista, puedeAsignar, onHecho, onSoltar }: Props) {
  const { estado, despachar, recargar } = lista;
  const marcadas = [...estado.vistos.values()];
  const [accion, setAccion] = useState<Accion | null>(null);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  // Sin nada marcado (se soltó, o cambió la lista) el diálogo no vuelve a abrirse solo con la próxima selección.
  if (accion && !marcadas.length) setAccion(null);
  const porMarcar = estado.items.some((f) => !estado.seleccion.has(f.id)) && marcadas.length < TOPE_SELECCION;

  function alTerminar(enviadas: FilaBandeja[], resultados: ResultadoFila[]) {
    const nombres = new Map(enviadas.map((f) => [f.id, nombreDeContacto(f.contacto, f.canal.tipo)]));
    const fallidas = resultados.filter((r) => !r.ok);
    despachar({ tipo: "desmarcar", ids: resultados.filter((r) => r.ok).map((r) => r.id) });
    for (const f of fallidas) if (f.codigo === "CONVERSACION_NO_ENCONTRADA") despachar({ tipo: "quitar", id: f.id });
    despachar({ tipo: "renovar", ids: fallidas.filter((f) => CAMBIARON.includes(f.codigo ?? "")).map((f) => f.id) });
    setResumen({
      hechas: resultados.length - fallidas.length,
      fallidas: fallidas.map((f) => ({ id: f.id, nombre: nombres.get(f.id) ?? "Conversación", motivo: f.message ?? "No se pudo completar." })),
    });
    setAccion(null);
    recargar();
    onHecho();
  }

  return (
    <>
      {resumen && (
        <div role="status" className="shrink-0 border-t border-line bg-surface px-3 py-2 text-sm">
          <div className="flex items-center gap-2">
            {resumen.fallidas.length ? <TriangleAlert aria-hidden className="size-4 shrink-0 text-warn-ink" /> : <CircleCheck aria-hidden className="size-4 shrink-0 text-ok-ink" />}
            <p className="flex-1 font-semibold">{titular(resumen)}</p>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar el resultado" onClick={() => setResumen(null)}>
              <X aria-hidden />
            </Button>
          </div>
          {resumen.fallidas.length > 0 && (
            <ul aria-label="Sin cambios" className="max-h-32 overflow-y-auto text-xs text-muted-foreground">
              {resumen.fallidas.map((f) => (
                <li key={f.id} className="py-0.5">
                  <span className="font-semibold text-ink">{f.nombre}</span>: {f.motivo}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {marcadas.length > 0 && (
        <section aria-label="Acciones sobre la selección" className="flex min-w-0 shrink-0 flex-col gap-2 border-t border-primary/30 bg-surface px-3 py-2 shadow-[0_-4px_12px_-8px] shadow-ink/20">
          <div className="flex items-center gap-2">
            <p aria-live="polite" className="flex-1 text-sm font-semibold whitespace-nowrap">
              {marcadas.length} {marcadas.length === 1 ? "seleccionada" : "seleccionadas"}
            </p>
            {porMarcar && (
              <Button type="button" variant="ghost" size="sm" className="px-1.5 text-xs" onClick={() => despachar({ tipo: "marcar", ids: estado.items.map((f) => f.id) })}>
                Marcar las cargadas
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Quitar la selección"
              onClick={() => {
                despachar({ tipo: "limpiarSeleccion" });
                onSoltar();
              }}
            >
              <X aria-hidden />
            </Button>
          </div>
          {marcadas.length >= TOPE_SELECCION && <p className="text-xs text-warn-ink">El máximo son {TOPE_SELECCION} por vez</p>}
          <div className="flex gap-1">
            {puedeAsignar && (
              <Button type="button" variant="outline" size="sm" className="min-w-0 flex-1 px-1.5" onClick={() => setAccion("asignar")}>
                <UserRoundPlus aria-hidden />
                Asignar
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" className="min-w-0 flex-1 px-1.5" onClick={() => setAccion("etiquetar")}>
              <Tag aria-hidden />
              Etiquetar
            </Button>
            <Button type="button" size="sm" className="min-w-0 flex-1 px-1.5" onClick={() => setAccion("resolver")}>
              <CircleCheck aria-hidden />
              Resolver
            </Button>
          </div>
        </section>
      )}
      {accion && marcadas.length > 0 && <DialogoAccion accion={accion} marcadas={marcadas} onCerrar={() => setAccion(null)} onTerminado={alTerminar} onSinRespuesta={recargar} />}
    </>
  );
}

type DialogoProps = {
  accion: Accion;
  marcadas: FilaBandeja[];
  onCerrar(): void;
  onTerminado(enviadas: FilaBandeja[], resultados: ResultadoFila[]): void;
  /** Se cortó la red: el cambio pudo aplicarse igual. */
  onSinRespuesta(): void;
};

function DialogoAccion({ accion, marcadas, onCerrar, onTerminado, onSinRespuesta }: DialogoProps) {
  const [persona, setPersona] = useState<Opcion | null>(null);
  const [equipo, setEquipo] = useState<Opcion | null>(null);
  const [etiquetas, setEtiquetas] = useState<Opcion[]>([]);
  const [modo, setModo] = useState<"agregar" | "quitar">("agregar");
  const [resultado, setResultado] = useState<Opcion | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** El doble clic llega antes de que el botón se deshabilite. */
  const enVuelo = useRef(false);
  const cuantas = marcadas.length;
  const alternar = (actual: Opcion | null, o: Opcion) => (actual?.id === o.id ? null : o);

  async function enviar() {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setEnviando(true);
    setError(null);
    const propio = {
      asignar: { ...(persona && { usuario_id: persona.id }), ...(equipo && { equipo_id: equipo.id }) },
      etiquetar: { etiqueta_ids: etiquetas.map((e) => e.id), modo_etiquetas: modo },
      resolver: resultado ? { resultado_id: resultado.id } : {},
    }[accion];
    const vistos = marcadas.map((f) => ({ id: f.id, ultimo_entrante_visto: f.ultimo_entrante_id, asignado_visto: f.asignado?.usuario_id ?? null }));
    try {
      const r = await pedir<{ resultados: ResultadoFila[] }>("masivo", { metodo: "POST", cuerpo: { ids: marcadas.map((f) => f.id), accion, ...propio, vistos } });
      onTerminado(marcadas, r.resultados);
    } catch (fallo) {
      if (fallo instanceof ErrorBandeja && (fallo.status === 0 || fallo.status >= 500)) onSinRespuesta();
      setError(fallo);
      setEnviando(false);
      enVuelo.current = false;
    }
  }

  const textos: Record<Accion, { titulo: string; detalle: string; confirmar: string; enviando: string; falta: boolean; cuerpo: ReactNode }> = {
    asignar: {
      titulo: `Asignar ${conversaciones(cuantas)}`,
      detalle: "Elegí una persona, un equipo o las dos cosas.",
      confirmar: "Asignar",
      enviando: "Asignando…",
      falta: !persona && !equipo,
      cuerpo: (
        <>
          <SelectorPersona elegida={persona?.id ?? null} onElegir={(o) => setPersona((a) => alternar(a, o))} />
          <SelectorEquipo elegido={equipo?.id ?? null} onElegir={(o) => setEquipo((a) => alternar(a, o))} />
        </>
      ),
    },
    etiquetar: {
      titulo: `Etiquetar ${conversaciones(cuantas)}`,
      detalle: "Las demás etiquetas de cada una no cambian.",
      confirmar: `${modo === "agregar" ? "Agregar" : "Quitar"} etiquetas`,
      enviando: "Etiquetando…",
      falta: !etiquetas.length,
      cuerpo: (
        <>
          <div className="flex gap-1.5">
            <Pulsador apretado={modo === "agregar"} onClick={() => setModo("agregar")}>
              Agregar
            </Pulsador>
            <Pulsador apretado={modo === "quitar"} onClick={() => setModo("quitar")}>
              Quitar
            </Pulsador>
          </div>
          <SelectorEtiquetas elegidas={etiquetas} onElegir={(o) => setEtiquetas((a) => (a.some((e) => e.id === o.id) ? a.filter((e) => e.id !== o.id) : [...a, o]))} />
        </>
      ),
    },
    resolver: {
      titulo: `Resolver ${conversaciones(cuantas)}`,
      detalle: "Elegí el resultado del cierre, si tu empresa los usa.",
      confirmar: `Resolver ${cuantas}`,
      enviando: "Resolviendo…",
      falta: false,
      cuerpo: <SelectorResultado elegido={resultado?.id ?? null} onElegir={(o) => setResultado((a) => alternar(a, o))} />,
    },
  };
  const t = textos[accion];

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && onCerrar()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.titulo}</DialogTitle>
          <DialogDescription>{t.detalle}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">{t.cuerpo}</div>
        {error instanceof ErrorBandeja && error.status === 401 ? (
          <AvisoSesion />
        ) : (
          error !== null && (
            <div role="alert">
              <Nota tono="bad">{mensajeDeError(error)}</Nota>
            </div>
          )
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="button" disabled={t.falta || enviando} onClick={() => void enviar()}>
            {enviando ? t.enviando : t.confirmar}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
