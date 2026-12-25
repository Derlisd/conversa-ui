"use client";

/** Une los eventos en vivo con lo que hay en pantalla: qué se relee, qué se quita, qué se avisa. Una sola conexión por pestaña. */
import { useCallback, useEffect, useMemo, useRef, type PointerEvent, type RefObject } from "react";
import { crearAvisador, planDeEvento, prepararSonido, tituloDePestania, usePreferencias } from "./avisos";
import type { EstadoConexion, EventoCliente } from "./eventos";
import type { useListaBandeja } from "./lista";
import type { Presencia } from "./presencia";
import { accionesPropias, compartirPropias } from "./propias";
import { agruparRecargas, type Recargas } from "./recargas";
import { TAMANIO } from "./url";
import { useEventosBandeja } from "./useEventosBandeja";

type Lista = ReturnType<typeof useListaBandeja>;
type Parte = "lista" | "contadores" | "hilo" | "presencia";
/** Lo que el tiempo real le pide a la conversación abierta. */
export type ConversacionViva = { refrescar(): void; releer(mensajeId: string): void; ocultar(): void };

const TIEMPOS = { quieto: 500, maximo: 1500 };
/** La API admite 120 lecturas por minuto y por ruta: con muchas filas cargadas, cada recarga son varias. */
const PAUSA_POR_PAGINA_MS = 750;

type Opciones = {
  yo: string;
  soloLectura: boolean;
  /** La conversación abierta. */
  abierta: string | null;
  lista: Lista;
  noLeidas: number;
  recargarContadores(): Promise<void>;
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
        const { lista: l, recargarContadores, conversacion, presencia } = actual.current;
        if (partes.has("hilo")) conversacion.current?.refrescar();
        if (partes.has("presencia")) presencia.reiniciar();
        await Promise.all([
          partes.has("lista") && l.ponerAlDia(() => encima.current || actual.current.lista.estado.seleccion.size > 0),
          partes.has("contadores") && recargarContadores(),
        ]);
      },
      { ...TIEMPOS, pausa: () => Math.ceil(actual.current.lista.estado.items.length / TAMANIO) * PAUSA_POR_PAGINA_MS },
    );
    const avisador = crearAvisador({ abrir: (id) => actual.current.onAbrir(id) });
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

  const onEvento = useCallback((e: EventoCliente) => {
    if (!motor.current) return;
    const { recargas, avisador } = motor.current;
    const { yo, soloLectura, abierta, lista: l, conversacion, presencia } = actual.current;
    if (e.tipo.startsWith("presencia.")) return presencia.aplicar(e);
    const mias = new Set(l.estado.items.flatMap((f) => (f.asignado?.usuario_id === yo ? [f.id] : [])));
    const plan = planDeEvento(e, { abierta, yo, mias, accionesPropias: accionesPropias() });
    if (plan.quitar) {
      l.despachar({ tipo: "quitar", id: plan.quitar });
      if (plan.quitar === abierta) conversacion.current?.ocultar();
      // Una recarga que ya salió puede traerla todavía: la que sigue la saca.
      recargas.pedir("lista");
    }
    if (plan.refrescarHilo) conversacion.current?.refrescar();
    if (plan.releerMensaje) conversacion.current?.releer(plan.releerMensaje);
    if (plan.refrescarLista) recargas.pedir("lista");
    if (plan.refrescarContadores) recargas.pedir("contadores");
    if (plan.avisar && !soloLectura) avisador.avisar(plan.avisar, e.conversacionId);
  }, []);
  const onRecargar = useCallback(() => motor.current?.recargas.pedir("lista", "contadores", "hilo", "presencia"), []);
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
