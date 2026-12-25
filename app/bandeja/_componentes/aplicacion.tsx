"use client";

import { LayoutDashboard, LogOut, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { salir } from "@/app/entrar/acciones";
import { Button, EmptyState } from "@/components/ui";
import { useContadores, useListaBandeja } from "@/lib/bandeja/lista";
import type { OrdenLista, Pestania, RolUsuario } from "@/lib/bandeja/tipos";
import { escribirUrl, leerUrl, type EstadoUrl } from "@/lib/bandeja/url";
import { nombreDeContacto } from "./fila";
import { Lista } from "./lista";
import { MarcoBandeja } from "./marco";
import { NavegacionBandeja } from "./navegacion-bandeja";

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

export function AplicacionBandeja({ contexto }: { contexto: Contexto }) {
  const parametros = useSearchParams();
  const url = leerUrl(new URLSearchParams(parametros.toString()));
  const router = useRouter();
  const lista = useListaBandeja(url);
  const { contadores, recargar: recargarContadores } = useContadores();
  const { recargar: recargarLista, estado } = lista;

  // La bandeja dejó de estar habilitada (o cambió de modo): lo decide de nuevo el servidor.
  const cambioDeModo = estado.codigo === "BANDEJA_SOLO_ADMIN" || estado.codigo === "BANDEJA_EN_MODO_CHATWOOT";
  useEffect(() => {
    if (cambioDeModo) router.refresh();
  }, [cambioDeModo, router]);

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
  }, [contexto.soloLectura, recargarLista]);

  const alElegirPestania = useCallback(
    (p: Pestania) => {
      elegirPestania(p);
      // En el celular la lista elegida quedaría tapada por la conversación.
      if (urlActual().conversacion && enAngosto()) setTimeout(volver);
      recargarContadores();
    },
    [recargarContadores],
  );

  function alTomar(id: string, seguir: boolean) {
    if (seguir) abrir(id);
    recargarLista();
    recargarContadores();
  }

  const fila = estado.items.find((f) => f.id === url.conversacion);

  return (
    <MarcoBandeja
      abierta={url.conversacion !== null}
      onVolver={volver}
      cabecera={
        <>
          <h1 className="font-display text-base font-bold">Bandeja</h1>
          <div className="ml-auto flex items-center gap-1.5">
            {contexto.rol === "ADMIN" && (
              <Button asChild variant="ghost" size="sm">
                <Link href="/mi-empresa">
                  <LayoutDashboard aria-hidden />
                  Panel
                </Link>
              </Button>
            )}
            <form action={salir}>
              <Button type="submit" variant="ghost" size="sm">
                <LogOut aria-hidden />
                Salir
              </Button>
            </form>
          </div>
        </>
      }
      aviso={contexto.soloLectura && <p className="shrink-0 bg-info-soft px-4 py-2 text-sm font-medium text-info-ink">Solo lectura: las conversaciones se atienden en otra herramienta</p>}
      navegacion={<NavegacionBandeja pestania={url.pestania} contadores={contadores} onElegir={alElegirPestania} />}
      lista={
        <Lista url={url} lista={lista} soloLectura={contexto.soloLectura} onBuscar={buscar} onOrdenar={ordenar} onLimpiar={limpiar} onAbrir={abrir} onTomada={alTomar} />
      }
      hilo={
        url.conversacion ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {fila && <p className="shrink-0 border-b border-line bg-surface px-4 py-3 text-sm font-semibold">{nombreDeContacto(fila.contacto)}</p>}
            <EmptyState icono={<MessagesSquare aria-hidden className="size-5" />} titulo="El historial todavía no está disponible" className="my-auto" />
          </div>
        ) : (
          <EmptyState icono={<MessagesSquare aria-hidden className="size-5" />} titulo="Elegí una conversación" descripcion="Se abre acá, sin perder tu lugar en la lista." className="my-auto" />
        )
      }
    />
  );
}
