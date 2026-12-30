"use client";

import { Bell, BellOff, BellRing, Columns3, LayoutDashboard, List, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, cn, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tecla } from "@/components/ui";
import { activarAvisos, cambiarPreferencia, prepararSonido, usePreferencias } from "@/lib/bandeja/avisos";
import { pedir } from "@/lib/bandeja/cliente";
import { mensajeDeError } from "@/lib/bandeja/errores";
import type { EstadoPresencia } from "@/lib/bandeja/tipos";
import type { VistaBandeja } from "@/lib/bandeja/vista-bandeja";
import type { Contexto } from "./aplicacion";
import { BotonSalir } from "./salir";

/** En el teléfono quedan solo los íconos, y tienen que entrar todos. */
const COMPACTO = "px-2 @3xl:px-3";

const esEstado = (v: unknown): v is EstadoPresencia => v === "DISPONIBLE" || v === "AUSENTE";

/** Mi «Disponible» o «Ausente»: decide si me llegan conversaciones nuevas. Cambia al tocarlo y vuelve atrás si la API no lo guardó. */
function MiPresencia() {
  const [estado, setEstado] = useState<EstadoPresencia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const guardando = useRef(false);

  useEffect(() => {
    const control = new AbortController();
    pedir<{ estado: EstadoPresencia }>("presencia", { signal: control.signal }).then(
      (r) => !control.signal.aborted && esEstado(r?.estado) && setEstado((e) => e ?? r.estado),
      () => undefined,
    );
    return () => control.abort();
  }, []);

  async function cambiar() {
    if (!estado || guardando.current) return;
    const nuevo = estado === "DISPONIBLE" ? "AUSENTE" : "DISPONIBLE";
    guardando.current = true;
    setEstado(nuevo);
    setError(null);
    try {
      await pedir("presencia", { metodo: "PUT", cuerpo: { estado: nuevo } });
    } catch (e) {
      setEstado(estado);
      setError(mensajeDeError(e));
    } finally {
      guardando.current = false;
    }
  }

  // Sin saber cómo estoy no se ofrece cambiarlo a ciegas.
  if (!estado) return null;
  const disponible = estado === "DISPONIBLE";
  return (
    <div className="relative">
      <Button type="button" variant="outline" size="sm" role="switch" aria-checked={disponible} aria-label="Disponible" onClick={() => void cambiar()}>
        <span aria-hidden className={cn("size-2 rounded-full", disponible ? "bg-ok" : "bg-muted-foreground/50")} />
        {disponible ? "Disponible" : "Ausente"}
      </Button>
      {error && (
        <p role="alert" className="absolute top-full right-0 z-20 mt-1 w-56 rounded-lg bg-bad-soft px-2.5 py-1.5 text-xs text-bad-ink shadow-md">
          No se guardó. {error}
        </p>
      )}
    </div>
  );
}

function BotonAvisos() {
  const { activos, sonido, asignaciones, mensajes } = usePreferencias();
  if (!activos) {
    return (
      <Button type="button" variant="ghost" size="sm" aria-label="Activar avisos" className={COMPACTO} onClick={() => void activarAvisos()}>
        <Bell aria-hidden />
        <span className="hidden @5xl:inline">Activar avisos</span>
      </Button>
    );
  }
  const bloqueadas = typeof Notification === "undefined" || Notification.permission !== "granted";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Avisos">
          {sonido ? <BellRing aria-hidden /> : <BellOff aria-hidden />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-64">
        <DropdownMenuCheckboxItem
          checked={sonido}
          onCheckedChange={(v) => {
            prepararSonido();
            cambiarPreferencia({ sonido: v === true });
          }}
        >
          Sonido
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={mensajes} onCheckedChange={(v) => cambiarPreferencia({ mensajes: v === true })}>
          Mensajes nuevos en mis conversaciones
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={asignaciones} onCheckedChange={(v) => cambiarPreferencia({ asignaciones: v === true })}>
          Si me asignan o me mencionan
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => cambiarPreferencia({ activos: false })}>Desactivar los avisos</DropdownMenuItem>
        {bloqueadas && <p className="px-2 py-1.5 text-xs text-muted-foreground">Este navegador no muestra las notificaciones: permitilas para este sitio en su configuración. Mientras tanto, solo suena.</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const VISTAS = [
  ["lista", "Lista", List],
  ["tablero", "Tablero", Columns3],
] as const;

/** Las dos maneras de ver la bandeja. En el teléfono no entran las dos: queda el botón de la otra. */
function Conmutador({ vista, onVista }: { vista: VistaBandeja; onVista(v: VistaBandeja): void }) {
  return (
    <div role="group" aria-label="Ver como" className="flex shrink-0 rounded-lg bg-muted p-0.5 ring-1 ring-line">
      {VISTAS.map(([clave, texto, Icono]) => (
        <button
          key={clave}
          type="button"
          aria-label={texto}
          aria-pressed={vista === clave}
          onClick={() => vista !== clave && onVista(clave)}
          className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary/50 [&_svg]:size-3.5", vista === clave ? "hidden bg-surface text-ink shadow-sm @3xl:flex" : "text-muted-foreground hover:text-ink")}
        >
          <Icono aria-hidden />
          <span className="hidden @3xl:inline">{texto}</span>
        </button>
      ))}
    </div>
  );
}

export function Cabecera({ contexto: { rol, soloLectura }, onBuscar, vista, onVista }: { contexto: Contexto; onBuscar(): void; vista: VistaBandeja; onVista(v: VistaBandeja): void }) {
  return (
    <>
      {/* En el teléfono no entra con todos los botones, y abajo ya está el nombre de la pestaña. */}
      <h1 className="sr-only font-display text-base font-bold @3xl:not-sr-only">Bandeja</h1>
      <Conmutador vista={vista} onVista={onVista} />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label="Buscar o ejecutar un comando"
        aria-keyshortcuts="Control+K Meta+K"
        className={cn(COMPACTO, "font-normal text-muted-foreground @3xl:ml-4 @3xl:w-64 @3xl:justify-start @3xl:border @3xl:border-line")}
        onClick={onBuscar}
      >
        <Search aria-hidden />
        <span className="hidden @3xl:inline">Buscar o ir a…</span>
        <Tecla className="ml-auto hidden @3xl:inline-flex pointer-coarse:hidden">Ctrl K</Tecla>
      </Button>
      <div className="ml-auto flex items-center @3xl:gap-1.5">
        {!soloLectura && (
          <>
            <MiPresencia />
            <BotonAvisos />
          </>
        )}
        {rol === "ADMIN" && (
          <Button asChild variant="ghost" size="sm" className={COMPACTO}>
            <Link href="/mi-empresa" aria-label="Panel">
              <LayoutDashboard aria-hidden />
              <span className="hidden @3xl:inline">Panel</span>
            </Link>
          </Button>
        )}
        <BotonSalir className={COMPACTO} />
      </div>
    </>
  );
}
