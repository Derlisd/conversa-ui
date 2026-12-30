"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, cn, Hoja } from "@/components/ui";

/** Con el teclado del teléfono abierto queda media pantalla: mientras se escribe, es para el hilo. */
const CEDE_AL_TECLADO = "[@media(max-height:30rem)]:group-has-[[data-redactor]_textarea:focus]/marco:hidden";

type Props = {
  cabecera: ReactNode;
  /** Franja bajo la cabecera (solo lectura, por ejemplo). */
  aviso?: ReactNode;
  navegacion: ReactNode;
  lista: ReactNode;
  /** Puede recibir cómo abrir el cajón del panel (si hay panel). */
  hilo: ReactNode | ((verCliente?: () => void) => ReactNode);
  /** El panel del cliente; sin él no hay columna ni cajón. */
  panel?: ReactNode;
  /** Al cambiar (también tras guardar una nueva), el cajón de las vistas se cierra. */
  vistaElegida?: string | null;
  /** Hay una conversación abierta. */
  abierta: boolean;
  /** El tablero ocupa el lugar de las columnas y la conversación se abre en un cajón a la derecha. */
  tablero?: ReactNode;
  /** Cierra ese cajón. */
  onCerrar?(): void;
};

/**
 * La bandeja por el ancho de su contenedor: menos de 48rem, una columna (las vistas en un cajón); desde 48rem, lista e hilo;
 * desde 64rem, además la navegación; desde 80rem, además el panel fijo (antes va en un cajón).
 * En una columna y con una conversación abierta no se ve la cabecera: queda una sola franja, la de la conversación.
 * Cada columna desliza por dentro: la página nunca.
 */
export function MarcoBandeja({ cabecera, aviso, navegacion, lista, hilo, panel, vistaElegida, abierta, tablero, onCerrar }: Props) {
  const [vistas, setVistas] = useState(false);
  const [vistaVista, setVistaVista] = useState(vistaElegida);
  if (vistaElegida !== vistaVista) {
    setVistaVista(vistaElegida);
    if (vistaElegida) setVistas(false);
  }
  const [cliente, setCliente] = useState(false);
  const hayPanel = abierta && Boolean(panel);
  // Se fue con el cajón abierto: con la próxima conversación no se abre solo.
  if (cliente && !hayPanel) setCliente(false);
  const raiz = useRef<HTMLDivElement>(null);
  // Al cerrar la conversación el foco vuelve a su fila: si no, el teclado queda en el aire.
  const ultima = useRef<string | null>(null);
  useEffect(() => {
    const actual = raiz.current?.querySelector<HTMLElement>("[data-fila][aria-current]")?.dataset.fila;
    if (abierta) {
      ultima.current = actual ?? ultima.current;
      return;
    }
    const enfocado = document.activeElement;
    if (ultima.current && (!enfocado || enfocado === document.body || !enfocado.isConnected)) {
      raiz.current?.querySelector<HTMLElement>(`[data-fila="${ultima.current}"]`)?.focus();
    }
    ultima.current = null;
  });
  // Escape cierra el cajón, salvo que sea de algo más: un menú, un diálogo o un campo en el que se está escribiendo.
  const cerrar = useRef(onCerrar);
  useEffect(() => {
    cerrar.current = onCerrar;
  });
  const enCajon = Boolean(tablero) && abierta;
  useEffect(() => {
    if (!enCajon) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if ((e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')) return;
      cerrar.current?.();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [enCajon]);
  // Al abrir el cajón, el foco va a su título.
  useEffect(() => {
    if (enCajon) raiz.current?.querySelector<HTMLElement>("[data-cajon]")?.focus();
  }, [enCajon]);
  return (
    <div ref={raiz} className="group/marco @container/marco flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <header className={cn("flex min-h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2", abierta && "hidden @3xl:flex", CEDE_AL_TECLADO)}>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Vistas" className={tablero ? undefined : "@5xl:hidden"} onClick={() => setVistas(true)}>
          <Menu aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-3">{cabecera}</div>
      </header>
      {/* En el teléfono, con una conversación abierta, la cabecera (y su título) no están. */}
      {abierta && <h1 className="sr-only @3xl:hidden">Bandeja</h1>}
      {aviso}
      {tablero ? (
        <div className="relative flex min-h-0 flex-1">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col">{tablero}</main>
          {abierta && (
            <aside data-cajon tabIndex={-1} aria-label="Conversación" className="absolute inset-y-0 right-0 z-30 flex w-full flex-col bg-canvas shadow-2xl outline-none duration-200 animate-in slide-in-from-right @3xl:w-[min(46rem,70%)] @3xl:border-l @3xl:border-line">
              <div className="hidden shrink-0 justify-end border-b border-line bg-surface px-2 py-1 @3xl:flex">
                <Button type="button" variant="ghost" size="sm" onClick={onCerrar}>
                  <X aria-hidden />
                  Cerrar
                </Button>
              </div>
              {typeof hilo === "function" ? hilo(hayPanel ? () => setCliente(true) : undefined) : hilo}
            </aside>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <div data-columna className="hidden w-52 shrink-0 overflow-y-auto border-r border-line bg-surface @5xl:block">
            {navegacion}
          </div>
          <section
            data-columna
            aria-label="Conversaciones"
            className={cn("min-h-0 min-w-0 flex-col bg-surface @3xl:w-80 @3xl:shrink-0 @3xl:border-r @3xl:border-line @7xl:w-88", abierta ? "hidden @3xl:flex" : "flex w-full")}
          >
            {lista}
          </section>
          <main data-columna className={cn("min-h-0 min-w-0 flex-1 flex-col", abierta ? "flex" : "hidden @3xl:flex")}>
            {typeof hilo === "function" ? hilo(hayPanel ? () => setCliente(true) : undefined) : hilo}
          </main>
          {hayPanel && (
            <aside data-columna aria-label="Cliente" className="hidden w-80 shrink-0 flex-col overflow-y-auto border-l border-line bg-surface p-3.5 @7xl:flex">
              {panel}
            </aside>
          )}
        </div>
      )}
      <Hoja abierta={vistas} onCambio={setVistas} titulo="Vistas" lado="izquierda">
        {/* Elegir algo marcado con `data-cierra-hoja` cierra el cajón; un diálogo abierto desde acá adentro, no. */}
        <div onClick={(e) => (e.target as Element).closest("[data-cierra-hoja]") && setVistas(false)}>{navegacion}</div>
      </Hoja>
      <Hoja abierta={cliente && hayPanel} onCambio={setCliente} titulo="Cliente">
        {panel}
      </Hoja>
    </div>
  );
}
