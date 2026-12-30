"use client";

/** Une los eventos en vivo con lo que hay en pantalla: qué se relee, qué se quita, qué se avisa. Una sola conexión por pestaña. */
import { useCallback, useEffect, useMemo, useRef, type PointerEvent, type RefObject } from "react";
import { crearAvisador, planDeEvento, prepararSonido, tituloDePestania, usePreferencias } from "./avisos";
import type { EstadoConexion, EventoCliente } from "./eventos";
import type { useListaBandeja } from "./lista";
import type { Presencia } from "./presencia";
import type { ControlTablero } from "./tablero";
import { tarjetasDe } from "./columnas";
import { accionesPropias, compartirPropias } from "./propias";
import { agruparRecargas, type Fallas, type Recargas } from "./recargas";
import { TAMANIO } from "./url";
import type { DetalleConversacion } from "./tipos";
import { useEventosBandeja } from "./useEventosBandeja";

type Lista = ReturnType<typeof useListaBandeja>;
/** El hilo de cada conversación espera por su lado. `mensaje <conversación> <id>`: uno solo, que puede no estar en la última página. */
type Parte = "lista" | "contadores" | "presencia" | `hilo ${string}` | `mensaje ${string} ${string}`;
/** Lo que el tiempo real le pide a la conversación abierta. */
export type ConversacionViva = { /** Termina con el error, si falló. */ ponerAlDia(mensajeId?: string): Promise<unknown>; ocultar(): void };

const rutaDe = (p: Parte) => (p.startsWith("mensaje ") ? `hilo ${p.split(" ")[1]}` : p);

const TIEMPOS = { quieto: 500, maximo: 1500 };
/** Cuánto hay que volver a traer al recargar. En el tablero, cada columna trae su primera página en el mismo pedido. */
const filasCargadas = ({ lista, tablero }: Opciones) => (tablero ? Math.max(0, ...(tablero.estado.columnas?.map((c) => c.items.length) ?? [])) : lista.estado.items.length);
/** La API admite 120 lecturas por minuto y por ruta: con muchas filas cargadas, cada recarga son varias. */
const PAUSA_POR_PAGINA_MS = 750;

type Opciones = {
  yo: string;
  soloLectura: boolean;
  /** La conversación abierta. */
  abierta: string | null;
  /** Lo último que cargó de ella. */
  detalle: DetalleConversacion | null;
  lista: Lista;
  /** Con el tablero a la vista, lo que se pone al día es él y no la lista. */
  tablero?: ControlTablero;
  noLeidas: number;
  recargarContadores(): Promise<unknown>;
  conversacion: RefObject<ConversacionViva | null>;
  presencia: Presencia;
  onAbrir(id: string): void;
  /** La persona dejó de poder usar la bandeja: lo decide de nuevo el servidor. */
  onSinAcceso(): void;
};

export type TiempoReal = {
  estado: EstadoConexion;
  reconectar(): void;
  /** Para la lista: mientras el cursor está encima, las filas no cambian de lugar. */
  quietud: { onPointerEnter(e: PointerEvent): void; onPointerLeave(): void };
};

export function useTiempoReal(o: Opciones): TiempoReal {
  const actual = useRef(o);
  useEffect(() => {
    actual.current = o;
  });

  const encima = useRef(false);
  const { despachar, estado: lista } = o.lista;
  const marcadas = lista.seleccion.size;
  useEffect(() => {
    if (!marcadas && !encima.current) despachar({ tipo: "acomodar" });
  }, [marcadas, despachar]);
  const quietud = useMemo(
    () => ({
      onPointerEnter: (e: PointerEvent) => {
        if (e.pointerType === "mouse") encima.current = true;
      },
      onPointerLeave: () => {
        encima.current = false;
        if (!actual.current.lista.estado.seleccion.size) actual.current.lista.despachar({ tipo: "acomodar" });
      },
    }),
    [],
  );

  // Antes que la conexión: su efecto corre después y ya lo encuentra.
  const motor = useRef<{ recargas: Recargas<Parte>; avisador: ReturnType<typeof crearAvisador> } | null>(null);
  useEffect(() => {
    const recargas = agruparRecargas<Parte>(
      async (partes) => {
        const { lista: l, tablero, recargarContadores, conversacion, presencia, abierta } = actual.current;
        const traer = (parte: Parte): Promise<unknown> | undefined => {
          if (parte === "lista") return tablero ? tablero.ponerAlDia() : l.ponerAlDia(() => encima.current || actual.current.lista.estado.seleccion.size > 0);
          if (parte === "contadores") return recargarContadores();
          if (parte === "presencia") return void presencia.reiniciar();
          const [, conv, mensaje] = parte.split(" ");
          return conv === abierta ? conversacion.current?.ponerAlDia(mensaje) : undefined;
        };
        const fallas: Fallas<Parte> = await Promise.all([...partes].map(async (p) => [p, await traer(p)] as const));
        return fallas.filter(([, error]) => error);
      },
      { ...TIEMPOS, pausa: () => Math.ceil(filasCargadas(actual.current) / TAMANIO) * PAUSA_POR_PAGINA_MS, ruta: rutaDe },
    );
    const avisador = crearAvisador({ abrir: (id) => actual.current.onAbrir(id), abierta: () => actual.current.abierta });
    motor.current = { recargas, avisador };
    const dejarDeCompartir = compartirPropias();
    return () => {
      motor.current = null;
      dejarDeCompartir();
      recargas.parar();
      avisador.parar();
      actual.current.presencia.parar();
    };
  }, []);

  // Cargó bien, la haya pedido quien la haya pedido: lo que falló antes no demora más. Y la que se cerró no espera nada.
  const { abierta, detalle } = o;
  useEffect(() => {
    if (detalle) motor.current?.recargas.anduvo(`hilo ${detalle.id}`);
  }, [detalle]);
  useEffect(() => {
    if (abierta) return () => motor.current?.recargas.olvidar(`hilo ${abierta}`);
  }, [abierta]);

  /** Si cada conversación es mía, según su último evento. */
  const sabidas = useRef(new Map<string, boolean>());
  const onEvento = useCallback((e: EventoCliente) => {
    if (!motor.current) return;
    const { recargas, avisador } = motor.current;
    const { yo, soloLectura, abierta, lista: l, tablero, conversacion, presencia } = actual.current;
    if (e.tipo.startsWith("presencia.")) return presencia.aplicar(e);
    const filas = tablero ? tarjetasDe(tablero.estado.columnas) : l.estado.items;
    const mias = new Set(filas.flatMap((f) => (f.asignado?.usuario_id === yo ? [f.id] : [])));
    // Lo que dijo el último evento es más nuevo que la fila, y también vale para las que no están en la lista.
    for (const [id, mia] of sabidas.current) {
      if (mia) mias.add(id);
      else mias.delete(id);
    }
    if (e.asignadoA !== undefined) sabidas.current.set(e.conversacionId, e.asignadoA === yo);
    else if (e.tipo === "conversacion.oculta") sabidas.current.set(e.conversacionId, false);
    if (tablero && e.tipo === "conversacion.etapa") {
      const d = e.datos ?? {};
      const etapa = d.etapa_id ?? d.etapaId;
      if (typeof etapa === "string") {
        tablero.porEtapa({ id: e.conversacionId, etapa_id: etapa, anterior_id: typeof d.anterior_id === "string" ? d.anterior_id : undefined, origen: d.origen === "PERSONA" ? "PERSONA" : "AUTO", motivo: typeof d.motivo === "string" ? d.motivo : null });
      }
    }
    // Pasó algo más con ella (se cerró, cambió de dueño…): vale lo que traiga la relectura. Leerla no cuenta.
    if (e.tipo !== "conversacion.etapa" && e.datos?.cambio !== "lectura") tablero?.soltarFijada(e.conversacionId);
    const plan = planDeEvento(e, { abierta, yo, mias, accionesPropias: accionesPropias() });
    if (plan.quitar) {
      if (tablero) tablero.quitar(plan.quitar);
      else l.despachar({ tipo: "quitar", id: plan.quitar });
      if (plan.quitar === abierta) conversacion.current?.ocultar();
      // Una recarga que ya salió puede traerla todavía: la que sigue la saca.
      recargas.pedir("lista");
    }
    // El hilo a la vista no espera a juntarse con nada; si falla, se vuelve a pedir con lo demás.
    const leer = (parte: Parte, mensajeId?: string) => {
      if (recargas.enEspera(parte)) return recargas.pedir(parte);
      void conversacion.current?.ponerAlDia(mensajeId).then((error) => error && recargas.fallo(parte, error));
    };
    if (plan.refrescarHilo) leer(`hilo ${e.conversacionId}`);
    if (plan.releerMensaje) leer(`mensaje ${e.conversacionId} ${plan.releerMensaje}`, plan.releerMensaje);
    if (plan.refrescarLista) recargas.pedir("lista");
    if (plan.refrescarContadores) recargas.pedir("contadores");
    if (plan.avisar && !soloLectura) avisador.avisar(plan.avisar, e.conversacionId);
  }, []);
  const onRecargar = useCallback(() => {
    // Pudieron perderse eventos: vale lo que traiga la lista.
    sabidas.current.clear();
    actual.current.tablero?.soltarFijada();
    motor.current?.recargas.reanudar();
    motor.current?.recargas.pedir("lista", "contadores", "presencia");
    const { abierta } = actual.current;
    if (abierta) motor.current?.recargas.pedir(`hilo ${abierta}`);
  }, []);
  const { estado, reconectar } = useEventosBandeja({ onEvento, onRecargar });

  useEffect(() => {
    if (estado === "sin_acceso") actual.current.onSinAcceso();
    if (estado !== "sin_sesion") return;
    // «Volver a entrar» abre otra pestaña: al volver a esta ya hay sesión.
    const alVolver = () => document.visibilityState === "visible" && reconectar();
    window.addEventListener("focus", alVolver);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.removeEventListener("focus", alVolver);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [estado, reconectar]);

  useEffect(() => {
    document.title = tituloDePestania(o.noLeidas);
  }, [o.noLeidas]);

  // Con los avisos ya activados de otro día, el navegador igual espera un gesto en esta página para dejarla sonar.
  const { activos } = usePreferencias();
  useEffect(() => {
    if (!activos) return;
    const gesto = () => {
      prepararSonido();
      soltar();
    };
    const soltar = () => {
      window.removeEventListener("pointerdown", gesto);
      window.removeEventListener("keydown", gesto);
    };
    window.addEventListener("pointerdown", gesto);
    window.addEventListener("keydown", gesto);
    return soltar;
  }, [activos]);

  return { estado, reconectar, quietud };
}
