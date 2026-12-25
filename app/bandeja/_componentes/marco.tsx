"use client";

import { Menu } from "lucide-react";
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
};

/**
 * La bandeja por el ancho de su contenedor: menos de 48rem, una columna (las vistas en un cajón); desde 48rem, lista e hilo;
 * desde 64rem, además la navegación; desde 80rem, además el panel fijo (antes va en un cajón).
 * En una columna y con una conversación abierta no se ve la cabecera: queda una sola franja, la de la conversación.
 * Cada columna desliza por dentro: la página nunca.
 */
export function MarcoBandeja({ cabecera, aviso, navegacion, lista, hilo, panel, vistaElegida, abierta }: Props) {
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
  return (
    <div ref={raiz} className="group/marco @container/marco flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <header className={cn("flex min-h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2", abierta && "hidden @3xl:flex", CEDE_AL_TECLADO)}>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Vistas" className="@5xl:hidden" onClick={() => setVistas(true)}>
          <Menu aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-3">{cabecera}</div>
      </header>
      {/* En el teléfono, con una conversación abierta, la cabecera (y su título) no están. */}
      {abierta && <h1 className="sr-only @3xl:hidden">Bandeja</h1>}
      {aviso}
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
