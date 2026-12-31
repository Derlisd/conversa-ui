"use client";

import { CircleCheck, MessagesSquare } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, EmptyState } from "@/components/ui";
import { nombreDeConversacion } from "@/lib/contacto";
import { useAtajos, type Atajo } from "@/lib/bandeja/atajos";
import { leerPreferencias } from "@/lib/bandeja/avisos";
import { recuperarEnvios } from "@/lib/bandeja/envio";
import { useContadores, useListaBandeja } from "@/lib/bandeja/lista";
import { alCambiarModo, esCambioDeModo } from "@/lib/bandeja/modo";
import { crearNombres } from "@/lib/bandeja/nombres";
import { useBorrado } from "@/lib/bandeja/borrado";
import { usePanel } from "@/lib/bandeja/panel";
import { compartirPersona, usarPersona, usePantallaDejada } from "@/lib/bandeja/persona";
import { ContextoPresencia, crearPresencia } from "@/lib/bandeja/presencia";
import { hayTextoSinEnviar, useAvisoAlSalir } from "@/lib/bandeja/redactor";
import { useTiempoReal } from "@/lib/bandeja/tiempo-real";
import { useTablero } from "@/lib/bandeja/tablero";
import { tarjetasDe } from "@/lib/bandeja/columnas";
import { leerVistaBandeja, recordarVistaBandeja, useVistaRecordada, type VistaBandeja } from "@/lib/bandeja/vista-bandeja";
import type { DetalleConversacion, FilaBandeja, FiltrosBandeja, OrdenLista, Pestania, RolUsuario, Vista } from "@/lib/bandeja/tipos";
import { consultaDeTablero, escribirUrl, leerUrl, type EstadoUrl } from "@/lib/bandeja/url";
import { AvisosDelBot } from "@/componentes/avisos-del-bot";
import { CanalesCaidos } from "./canales-caidos";
import { AvisosEnvios } from "./avisos-envios";
import { AyudaAtajos } from "./ayuda-atajos";
import { BandaCaida, EnCaida, estadoDe, useCaida, type ParteDeLaPantalla } from "./caida";
import { Cabecera } from "./cabecera";
import { AvisoConexion } from "./conexion";
import { Conversacion, type RefConversacion } from "./conversacion";
import { FiltrosActivos, PanelFiltros, useNombres } from "./filtros";
import { Buscador, Lista } from "./lista";
import { MarcoBandeja } from "./marco";
import { NavegacionBandeja } from "./navegacion-bandeja";
import { Paleta } from "./paleta";
import { PanelCliente } from "./panel-cliente";
import { NoticiaDe, Resuelta, type Noticia } from "./resuelta";
import { VistaTablero } from "./tablero";
import { filtrosDe, pestaniaDe, useVistas, VistasGuardadas } from "./vistas";

export type Contexto = { yo: string; rol: RolUsuario; soloLectura: boolean };

/**
 * La conversación abierta y los filtros viven en la URL. Se escribe con `history`, que Next refleja en `useSearchParams` sin
 * volver al servidor. Cada cambio parte de la URL de ese instante (no de la del último dibujo).
 */
const urlActual = () => leerUrl(new URLSearchParams(window.location.search));
/** Marca de «a esta entrada se llegó abriendo desde la lista». Un objeto nuevo cada vez: el de Next haría que ignore el cambio. */
const marca = () => (window.history.state?.conversacionAbierta ? { conversacionAbierta: true } : null);
const reemplazar = (e: EstadoUrl) => window.history.replaceState(marca(), "", escribirUrl(e));
const ordenInicial = (p: Pestania): OrdenLista => (p === "cerradas" ? "recientes" : "prioridad");

function abrir(id: string) {
  const antes = urlActual();
  const ruta = escribirUrl({ ...antes, conversacion: id });
  // Solo la primera suma historial: Atrás (también el del teléfono) vuelve a la lista, no a la conversación anterior.
  if (antes.conversacion) window.history.replaceState(marca(), "", ruta);
  else window.history.pushState({ conversacionAbierta: true }, "", ruta);
}

/** Menos de 48rem: el hilo tapa la lista (el corte de `MarcoBandeja`, que ocupa toda la pantalla). */
const enAngosto = () => window.matchMedia?.("(max-width: 47.99rem)").matches ?? false;

function volver() {
  if (window.history.state?.conversacionAbierta) window.history.back();
  else reemplazar({ ...urlActual(), conversacion: null });
}

function buscar(q: string) {
  const e = urlActual();
  const filtros = { ...e.filtros, q: q || undefined };
  if (!q) delete filtros.q;
  reemplazar({ ...e, filtros });
}

const ordenar = (orden: OrdenLista) => reemplazar({ ...urlActual(), orden });

function elegirPestania(pestania: Pestania) {
  const e = urlActual();
  // El orden elegido a mano se mantiene; el de siempre pasa a ser el de la pestaña nueva.
  const orden = e.orden === ordenInicial(e.pestania) || (pestania === "cerradas" && e.orden === "prioridad") ? ordenInicial(pestania) : e.orden;
  reemplazar({ ...e, pestania, orden, vista: null });
}

function limpiar() {
  const e = urlActual();
  reemplazar({ ...e, vista: null, orden: ordenInicial(e.pestania), filtros: {} });
}

/** Los filtros puestos a mano. La vista sigue aplicada mientras no se le cambie ni quite ninguno de los suyos. */
function filtrar(filtros: FiltrosBandeja, vista: Vista | undefined) {
  const e = urlActual();
  const respetada = Object.entries(filtrosDe(vista)).every(([campo, v]) => JSON.stringify(filtros[campo as keyof FiltrosBandeja]) === JSON.stringify(v));
  reemplazar({ ...e, vista: respetada ? e.vista : null, filtros });
}

/** Abre la vista en su pestaña, con sus filtros. */
function elegirVista(vista: Vista | null) {
  const e = urlActual();
  if (!vista) return reemplazar({ ...e, vista: null });
  const pestania = pestaniaDe(vista);
  const orden = pestania === "cerradas" && vista.orden_lista === "prioridad" ? "recientes" : vista.orden_lista;
  reemplazar({ ...e, pestania, orden, vista: vista.id, filtros: {} });
}

function verComo(vista: VistaBandeja) {
  recordarVistaBandeja(vista);
  const { modo: _, ...e } = urlActual();
  reemplazar(vista === "tablero" ? { ...e, modo: "tablero" } : e);
}

/** En `porEnfocar`, cuando no se abre ninguna. */
const LA_LISTA = "lista";

const seVe = (e: HTMLElement) => e.checkVisibility?.() ?? true;

/** Lleva el foco por las filas a la vista. Sin foco en ninguna sigue desde la abierta o, si no, desde la última en la que se estuvo. */
function useFocoEnLista(abierta: string | null) {
  const ultima = useRef<string | null>(null);
  useEffect(() => {
    if (abierta) ultima.current = abierta;
  }, [abierta]);
  return (paso: -1 | 0 | 1): HTMLElement | undefined => {
    const filas = [...document.querySelectorAll<HTMLElement>("[data-fila]")].filter(seVe);
    const enfocada = filas.findIndex((f) => f === document.activeElement);
    // Enter es para la lista: leyendo el hilo no abre otra.
    if (!paso && enfocada < 0 && document.activeElement !== document.body) return undefined;
    const actual = paso ? filas.findIndex((f) => f.hasAttribute("aria-current")) : -1;
    const desde = [enfocada, actual, filas.findIndex((f) => f.dataset.fila === ultima.current)].find((i) => i >= 0);
    const destino = desde === undefined ? (paso ? filas[0] : undefined) : filas[Math.min(Math.max(desde + paso, 0), filas.length - 1)];
    if (!destino) return undefined;
    ultima.current = destino.dataset.fila!;
    destino.focus();
    return destino;
  };
}

/**
 * Después de resolver, la que sigue en el orden que se veía (o la primera que queda). El orden se recuerda con la abierta adentro:
 * la recarga en vivo puede sacarla de la lista antes de que conteste la API.
 */
function useSiguiente({ items, enEspera }: { items: FilaBandeja[]; /** Lo último que trajo la API, si todavía no se acomodó. */ enEspera?: FilaBandeja[] }, abierta: string | null) {
  const orden = useRef<string[]>([]);
  useEffect(() => {
    if (items.some((f) => f.id === abierta)) orden.current = items.map((f) => f.id);
  }, [items, abierta]);
  return (resuelta: string): string | null => {
    const quedan = new Set((enEspera ?? items).filter((f) => f.id !== resuelta && f.estado !== "CERRADA").map((f) => f.id));
    const lugar = orden.current.indexOf(resuelta);
    return orden.current.slice(lugar + 1).find((id) => quedan.has(id)) ?? [...quedan][0] ?? null;
  };
}

/** `persona`: la persona y la empresa de la sesión (`personaDe`). Se monta con esa `key`. */
export function AplicacionBandeja({ persona, contexto }: { persona: string; contexto: Contexto }) {
  useState(() => usarPersona(persona));
  const dejada = usePantallaDejada();
  useEffect(() => compartirPersona(persona), [persona]);
  return dejada ? null : <Aplicacion persona={persona} contexto={contexto} />;
}

function Aplicacion({ persona, contexto }: { persona: string; contexto: Contexto }) {
  const parametros = useSearchParams();
  const url = leerUrl(new URLSearchParams(parametros.toString()));
  const router = useRouter();
  // La URL manda; sin ella, lo que esta persona eligió la última vez (que entonces se escribe en la URL).
  const recordada = useVistaRecordada();
  const enTablero = (url.modo ?? recordada) === "tablero";
  const faltaEnUrl = enTablero && !url.modo;
  useEffect(() => {
    if (!faltaEnUrl) return;
    // Después de que Next empiece a escuchar `history`.
    const espera = setTimeout(() => reemplazar({ ...urlActual(), modo: "tablero" }));
    return () => clearTimeout(espera);
  }, [faltaEnUrl]);
  const lista = useListaBandeja(url, !enTablero);
  const { contadores, recargar: recargarContadores } = useContadores();
  const { recargar: recargarLista, estado, despachar } = lista;
  const [nombresHilo] = useState(crearNombres);
  useAvisoAlSalir();
  const panel = usePanel(url.conversacion);
  const [detalle, setDetalle] = useState<DetalleConversacion | null>(null);
  /** La abierta que dejó de verse: su panel se cierra con ella. */
  const [sinAcceso, setSinAcceso] = useState<string | null>(null);
  const { recargar: recargarPanel } = panel;
  const conversacion = useRef<RefConversacion>(null);
  /** La que se abrió desde el botón de su tarjeta: al llegar se hace lo sugerido, con lo que diga la API en ese momento. */
  const porHacer = useRef<string | null>(null);
  const alLlegarDetalle = useCallback(
    (d: DetalleConversacion | null) => {
      setDetalle(d);
      // Otra que llega mientras tanto es que la persona cambió de idea.
      if (d && porHacer.current && d.id === urlActual().conversacion) {
        if (porHacer.current === d.id) conversacion.current?.hacer();
        porHacer.current = null;
      }
      if (!d || d.id !== sinAcceso) return;
      setSinAcceso(null);
      recargarPanel();
    },
    [sinAcceso, recargarPanel],
  );

  // La bandeja dejó de estar habilitada (o cambió de modo): lo decide de nuevo el servidor.
  const cambioDeModo = esCambioDeModo(estado.codigo);
  useEffect(() => {
    if (cambioDeModo) router.refresh();
  }, [cambioDeModo, router]);
  // También si lo rechazado fue un envío, una acción o la IA. Lo escrito vive fuera de los componentes: no se pierde.
  useEffect(() => alCambiarModo(() => router.refresh()), [router]);
  // Quien puede leer en los dos modos no recibe ningún error: se entera por los contadores, que se releen con cada «recargar».
  useEffect(() => {
    if (contadores?.modo && (contadores.modo === "CHATWOOT") !== contexto.soloLectura) router.refresh();
  }, [contadores, contexto.soloLectura, router]);

  // Volver (el botón o el Atrás del teléfono) cierra la conversación, pero no deshace lo que se eligió con ella abierta: la
  // entrada anterior del historial tiene la lista de antes, y se le escribe la de ahora.
  const elegido = useRef(url);
  useLayoutEffect(() => {
    elegido.current = url;
  });
  useEffect(() => {
    const alVolver = () => {
      const antes = elegido.current;
      if (!antes.conversacion || urlActual().conversacion) return;
      // Después de que Next restaure la entrada a la que se volvió.
      setTimeout(() => reemplazar({ ...antes, conversacion: null }));
    };
    window.addEventListener("popstate", alVolver, { capture: true });
    return () => window.removeEventListener("popstate", alVolver, { capture: true });
  }, []);

  // Al cambiar de modo, lo cargado (y su error) es del modo anterior.
  const modoVisto = useRef(contexto.soloLectura);
  useEffect(() => {
    if (modoVisto.current === contexto.soloLectura) return;
    modoVisto.current = contexto.soloLectura;
    recargarLista();
    recargarContadores();
  }, [contexto.soloLectura, recargarLista, recargarContadores]);

  const alElegirPestania = useCallback(
    (p: Pestania) => {
      // Las pestañas son de la lista: elegir una desde la paleta la trae.
      if (urlActual().modo || leerVistaBandeja() === "tablero") verComo("lista");
      elegirPestania(p);
      // En el celular la lista elegida quedaría tapada por la conversación.
      if (urlActual().conversacion && enAngosto()) setTimeout(volver);
      recargarContadores();
    },
    [recargarContadores],
  );

  const [noticia, setNoticia] = useState<Noticia | null>(null);
  function alTomar(fila: FilaBandeja, seguir: boolean) {
    const { id } = fila;
    if (seguir) abrir(id);
    else setNoticia({ id, nombre: nombreDeConversacion(fila), texto: `Tomaste la conversación de ${nombreDeConversacion(fila)}.` });
    alCambiar();
  }

  function alCambiar() {
    if (enTablero) void tablero.ponerAlDia();
    else recargarLista();
    recargarContadores();
  }

  /** La fila deja de estar en negrita ya, sin recargar la lista. */
  function alLeer(id: string) {
    if (enTablero) tablero.parchear(id, { no_leidos: 0, menciones_sin_leer: 0 });
    const leida = estado.items.find((f) => f.id === id);
    if (leida) despachar({ tipo: "fila", fila: { ...leida, no_leidos: 0, menciones_sin_leer: 0 } });
    recargarContadores();
  }

  // Un envío puede terminar cuando ya se cambió de conversación o de pestaña: actúa sobre la lista de ese momento.
  const actuales = useRef({ alCambiar, alLeer, alResolver });
  useEffect(() => {
    actuales.current = { alCambiar, alLeer, alResolver };
  });
  const trasCambio = useCallback(() => actuales.current.alCambiar(), []);
  useEffect(() => recuperarEnvios(contexto.yo, trasCambio), [contexto.yo, trasCambio]);
  const trasLeer = useCallback((id: string) => actuales.current.alLeer(id), []);
  const trasResolver = useCallback((id: string, nombre: string) => actuales.current.alResolver(id, nombre), []);

  const [presencia] = useState(() => crearPresencia(contexto.yo));
  const compartido = useMemo(() => (contexto.soloLectura ? null : { presencia, nombres: nombresHilo }), [contexto.soloLectura, presencia, nombresHilo]);
  const vistas = useVistas();
  const vista = vistas.vistas?.find((v) => v.id === url.vista);
  // Lo mismo que aplica la API: los filtros de la vista más los de la URL, que ganan.
  const filtros = { ...filtrosDe(vista), ...url.filtros };
  // Con una vista en la URL todavía sin leer no se sabe qué filtrar: se espera.
  const faltaLaVista = Boolean(url.vista) && !vistas.vistas && !vistas.error;
  const tablero = useTablero(consultaDeTablero(filtros).toString(), enTablero && !faltaLaVista);
  const tarjetas = tarjetasDe(tablero.estado.columnas);
  const cambioDeModoEnTablero = enTablero && esCambioDeModo(tablero.estado.codigo);
  useEffect(() => {
    if (cambioDeModoEnTablero) router.refresh();
  }, [cambioDeModoEnTablero, router]);
  const vivo = useTiempoReal({
    tablero: enTablero ? tablero : undefined,
    ...contexto,
    abierta: url.conversacion,
    detalle,
    lista,
    noLeidas: contadores?.no_leidas_mias ?? 0,
    recargarContadores,
    conversacion,
    presencia,
    onAbrir: abrir,
    onSinAcceso: () => router.refresh(),
  });

  const nombres = useNombres(filtros);
  const alFiltrar = (f: FiltrosBandeja) => filtrar(f, vista);
  const alElegirVista = (v: Vista | null) => {
    elegirVista(v);
    recargarContadores();
    if (v && urlActual().conversacion && enAngosto()) setTimeout(volver);
  };

  const fila: FilaBandeja | undefined = (enTablero ? tarjetas : estado.items).find((f) => f.id === url.conversacion);

  const [hilo, setHilo] = useState<{ id: string; estado: ParteDeLaPantalla["estado"] } | null>(null);
  const alEstadoDelHilo = useCallback((id: string, como: ParteDeLaPantalla["estado"]) => setHilo({ id, estado: como }), []);
  // Lo principal es lo que se está mirando: con el tablero a la vista la lista ni se pide.
  const principal = enTablero ? tablero.estado : estado;
  const caida = useCaida([
    { estado: estadoDe(principal.caida, principal.fase === "cargando"), reintentar: enTablero ? tablero.reintentar : recargarLista },
    { estado: hilo && hilo.id === url.conversacion ? hilo.estado : "bien", reintentar: () => conversacion.current?.refrescar() },
    { estado: estadoDe(panel.caida, panel.cargando), reintentar: recargarPanel },
    { estado: estadoDe(vistas.caida, vistas.cargando), reintentar: vistas.recargar },
  ], vivo.estado === "reconectando");

  const [resuelta, setResuelta] = useState<{ id: string; nombre: string; sinEnviar: boolean } | null>(null);
  const siguienteDe = useSiguiente(estado, url.conversacion);
  /** La que se abrió sola (o la lista, si no quedó ninguna): el foco va a su título, porque el botón que lo tenía ya no está. */
  const porEnfocar = useRef<string | null>(null);
  useEffect(() => {
    if (porEnfocar.current !== (url.conversacion ?? LA_LISTA)) return;
    porEnfocar.current = null;
    document.querySelector<HTMLElement>(url.conversacion ? "[data-conversacion] h2" : "[data-titulo-lista]")?.focus();
  }, [url.conversacion]);
  function irA(id: string) {
    porEnfocar.current = urlActual().conversacion === id ? null : id;
    abrir(id);
  }
  function alResolver(id: string, nombre: string) {
    if (!leerPreferencias().siguiente || urlActual().conversacion !== id) return;
    // En el tablero se vuelve a las columnas: elegir la que sigue es de la persona.
    const siguiente = enAngosto() || enTablero ? null : siguienteDe(id);
    despachar({ tipo: "quitar", id });
    if (enTablero) tablero.quitar(id);
    setResuelta({ id, nombre, sinEnviar: hayTextoSinEnviar(`${contexto.yo}:${id}`) });
    if (siguiente) return irA(siguiente);
    if (!enTablero) porEnfocar.current = LA_LISTA;
    volver();
  }
  const yaEsta = detalle && detalle.id === url.conversacion ? detalle.id : null;
  const alHacerDesdeTarjeta = useCallback(
    (id: string) => {
      if (yaEsta === id) return conversacion.current?.hacer();
      porHacer.current = id;
      abrir(id);
    },
    [yaEsta],
  );
  const sinNinguna = resuelta !== null && estado.fase === "listo" && !estado.items.length;

  const [paleta, setPaleta] = useState(false);
  const [ayuda, setAyuda] = useState(false);
  const moverFoco = useFocoEnLista(url.conversacion);
  const deLaAbierta = detalle?.id === url.conversacion ? detalle : null;
  /** Borrados los datos, la conversación abierta se vuelve a montar: nada de lo que estaba leído queda a la vista. */
  const [borrados, setBorrados] = useState(0);
  const alBorrar = useCallback(() => {
    setBorrados((n) => n + 1);
    recargarPanel();
    actuales.current.alCambiar();
  }, [recargarPanel]);
  const borrado = useBorrado(url.conversacion, contexto.rol === "ADMIN" ? deLaAbierta?.contacto.id : undefined, deLaAbierta?.ultimo_entrante_id ?? null, alBorrar);
  function alAtajo(atajo: Atajo) {
    const { puede_responder = false, puede_escribir = false } = deLaAbierta?.permisos ?? {};
    const c = conversacion.current;
    switch (atajo) {
      case "paleta":
        return setPaleta(true);
      case "ayuda":
        return setAyuda(true);
      case "siguiente":
        return void moverFoco(1);
      case "anterior":
        return void moverFoco(-1);
      case "abrir":
        return moverFoco(0)?.click();
      case "responder":
        return puede_responder ? c?.enfocar("respuesta") : undefined;
      case "rapida":
        return puede_responder ? c?.rapidas() : undefined;
      case "sugerir":
        return c?.sugerir();
      case "nota":
        return puede_escribir ? c?.enfocar("nota") : undefined;
      default:
        return c?.accion(atajo);
    }
  }
  useAtajos(alAtajo);

  return (
    <ContextoPresencia value={compartido}>
      <EnCaida value={caida.enCaida}>
        <MarcoBandeja
          vistaElegida={url.vista}
          abierta={url.conversacion !== null}
          cabecera={<Cabecera contexto={contexto} onBuscar={() => setPaleta(true)} vista={enTablero ? "tablero" : "lista"} onVista={verComo} />}
          onCerrar={volver}
          tablero={
            enTablero ? (
              <VistaTablero
                tablero={tablero}
                abierta={url.conversacion}
                puedeMover={!contexto.soloLectura}
                onAbrir={abrir}
                onHacer={alHacerDesdeTarjeta}
                hayFiltros={Object.values({ ...filtros, estado: undefined }).some(Boolean)}
                onLimpiar={limpiar}
              >
                <div className="flex items-center gap-2 @3xl:w-[32rem]">
                  <div className="min-w-0 flex-1">
                    <Buscador q={url.filtros.q ?? ""} onBuscar={buscar} />
                  </div>
                  {!contexto.soloLectura && (
                    <Button type="button" variant="outline" size="sm" aria-pressed={filtros.asignado === "yo"} className={filtros.asignado === "yo" ? "border-primary bg-primary/10" : undefined} onClick={() => alFiltrar({ ...filtros, asignado: filtros.asignado === "yo" ? undefined : "yo" })}>
                      Solo las mías
                    </Button>
                  )}
                  <PanelFiltros sinEstado filtros={{ ...filtros, estado: undefined }} nombres={nombres} onCambio={alFiltrar} onLimpiar={limpiar} />
                </div>
                <FiltrosActivos className="min-w-0 border-0 py-0 @3xl:flex-1" filtros={{ ...filtros, estado: undefined }} nombres={nombres} onCambio={alFiltrar} vista={vista?.nombre} onSoltarVista={() => elegirVista(null)} onLimpiar={limpiar} />
              </VistaTablero>
            ) : undefined
          }
          aviso={
            <>
              {caida.enCaida && <BandaCaida cargando={caida.cargando} onReintentar={caida.reintentar} />}
              {!(caida.enCaida && vivo.estado === "reconectando") && <AvisoConexion estado={vivo.estado} sesionAvisada={Boolean(principal.sesionVencida)} onReconectar={vivo.reconectar} />}
              {contexto.soloLectura && <p className="shrink-0 bg-info-soft px-4 py-2 text-sm font-medium text-info-ink">Solo lectura: las conversaciones se atienden en otra herramienta</p>}
              <CanalesCaidos canales={contadores?.canales_caidos} rol={contexto.rol} />
              {contexto.rol === "ADMIN" && <AvisosDelBot persona={persona} sinCanales />}
              <AvisosEnvios yo={contexto.yo} abierta={url.conversacion} onIr={abrir} />
            </>
          }
          navegacion={
            enTablero ? (
              // Las pestañas son de la lista; en el tablero valen las vistas guardadas, por sus filtros.
              <div className="p-2">
                <VistasGuardadas url={url} filtros={filtros} nombres={nombres} rol={contexto.rol} estado={vistas} onElegir={alElegirVista} />
              </div>
            ) : (
              <NavegacionBandeja pestania={url.pestania} contadores={contadores} onElegir={alElegirPestania}>
                <VistasGuardadas url={url} filtros={filtros} nombres={nombres} rol={contexto.rol} estado={vistas} onElegir={alElegirVista} />
              </NavegacionBandeja>
            )
          }
          lista={
            <Lista
              url={url}
              lista={lista}
              quietud={vivo.quietud}
              permisos={contadores?.permisos}
              soloLectura={contexto.soloLectura}
              onBuscar={buscar}
              onOrdenar={ordenar}
              onLimpiar={limpiar}
              onAbrir={abrir}
              onTomada={alTomar}
              onHecho={recargarContadores}
              titulo={vista?.nombre}
              acciones={<PanelFiltros filtros={filtros} nombres={nombres} onCambio={alFiltrar} onLimpiar={limpiar} />}
            >
              <FiltrosActivos filtros={filtros} nombres={nombres} onCambio={alFiltrar} vista={vista?.nombre} onSoltarVista={() => elegirVista(null)} onLimpiar={limpiar} />
            </Lista>
          }
          panel={
            url.conversacion && !panel.noDisponible && sinAcceso !== url.conversacion ? (
              <PanelCliente key={url.conversacion} detalle={deLaAbierta} soloLectura={contexto.soloLectura} panel={panel} borrado={contexto.rol === "ADMIN" ? borrado : undefined} />
            ) : undefined
          }
          hilo={(verCliente) =>
            url.conversacion ? (
              <Conversacion
                key={`${url.conversacion}:${borrados}`}
                ref={conversacion}
                id={url.conversacion}
                nombre={fila && nombreDeConversacion(fila)}
                contexto={contexto}
                nombres={nombresHilo}
                onCambio={trasCambio}
                onLeida={trasLeer}
                onNoDisponible={(id) => {
                  setSinAcceso(id);
                  despachar({ tipo: "quitar", id });
                  tablero.quitar(id);
                }}
                onModo={() => router.refresh()}
                onVolver={volver}
                onIr={abrir}
                onDetalle={alLlegarDetalle}
                onEstado={alEstadoDelHilo}
                onResuelta={trasResolver}
                onCliente={verCliente}
              />
            ) : sinNinguna ? (
              <EmptyState icono={<CircleCheck aria-hidden className="size-5" />} titulo="No queda ninguna en esta lista" descripcion="Cuando entre otra, la vas a ver acá. También podés mirar las otras pestañas." className="my-auto" />
            ) : (
              <EmptyState icono={<MessagesSquare aria-hidden className="size-5" />} titulo="Elegí una conversación" descripcion="Se abre acá, sin perder tu lugar en la lista." className="my-auto" />
            )
          }
        />
        <Paleta
          abierta={paleta}
          onCambio={setPaleta}
          yo={contexto.yo}
          soloLectura={contexto.soloLectura}
          detalle={deLaAbierta}
          vistas={vistas.vistas ?? []}
          onAbrir={abrir}
          onPestania={alElegirPestania}
          onVista={alElegirVista}
          onAccion={(accion) => conversacion.current?.accion(accion)}
          onAtajo={alAtajo}
        />
        <AyudaAtajos abierta={ayuda} onCambio={setAyuda} />
        {/* Sobre la lista, no sobre lo que se está por escribir. */}
        <div role="status" className="pointer-events-none fixed inset-x-3 bottom-3 z-40 flex flex-col gap-2 min-[48rem]:right-auto min-[48rem]:w-96">
          {noticia && (
            <NoticiaDe
              {...noticia}
              onIr={
                noticia.id === url.conversacion
                  ? undefined
                  : () => {
                      setNoticia(null);
                      irA(noticia.id);
                    }
              }
              onCerrar={() => setNoticia(null)}
            />
          )}
          {resuelta && (
            <Resuelta
              key={resuelta.id}
              {...resuelta}
              onReabierta={(id, seguir, contar) => {
                setResuelta((r) => (r?.id === resuelta.id ? null : r));
                setNoticia(contar);
                if (seguir) irA(id);
                // La pudo haber abierto por su cuenta.
                else if (urlActual().conversacion === id) conversacion.current?.refrescar();
                trasCambio();
              }}
              onNoticia={setNoticia}
              onCerrar={() => setResuelta(null)}
            />
          )}
        </div>
      </EnCaida>
    </ContextoPresencia>
  );
}
