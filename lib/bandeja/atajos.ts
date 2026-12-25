/** Los atajos de teclado de la bandeja: qué pide cada tecla y cuándo no pide nada. */
import { useEffect, useEffectEvent } from "react";

export type Atajo = "paleta" | "siguiente" | "anterior" | "abrir" | "responder" | "nota" | "rapida" | "sugerir" | "resolver" | "asignar" | "posponer" | "ayuda";

/** Todos, en el orden en que los muestra la ayuda. */
export const ATAJOS: readonly { atajo: Atajo; tecla: string; titulo: string; grupo: "Moverse" | "Esta conversación" }[] = [
  { atajo: "paleta", tecla: "Ctrl K", titulo: "Buscar una conversación o ejecutar un comando", grupo: "Moverse" },
  { atajo: "siguiente", tecla: "J", titulo: "Bajar en la lista", grupo: "Moverse" },
  { atajo: "anterior", tecla: "K", titulo: "Subir en la lista", grupo: "Moverse" },
  { atajo: "abrir", tecla: "Enter", titulo: "Abrir la conversación elegida", grupo: "Moverse" },
  { atajo: "ayuda", tecla: "?", titulo: "Ver los atajos de teclado", grupo: "Moverse" },
  { atajo: "responder", tecla: "R", titulo: "Responder", grupo: "Esta conversación" },
  { atajo: "nota", tecla: "N", titulo: "Escribir una nota interna", grupo: "Esta conversación" },
  { atajo: "rapida", tecla: "/", titulo: "Usar una respuesta rápida", grupo: "Esta conversación" },
  { atajo: "sugerir", tecla: "Ctrl J", titulo: "Sugerir una respuesta con IA", grupo: "Esta conversación" },
  { atajo: "asignar", tecla: "A", titulo: "Asignar", grupo: "Esta conversación" },
  { atajo: "posponer", tecla: "P", titulo: "Posponer", grupo: "Esta conversación" },
  { atajo: "resolver", tecla: "E", titulo: "Resolver", grupo: "Esta conversación" },
];

const POR_TECLA = new Map(ATAJOS.filter((a) => !a.tecla.startsWith("Ctrl ")).map((a) => [a.tecla.toLowerCase(), a.atajo]));

const SE_ESCRIBE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const ENCIMA = '[role="dialog"], [role="alertdialog"], [role="menu"]';
/** Lo que ya hace algo con Enter. */
const CON_ENTER = 'button, a, summary, [role="button"], [role="option"], [role="tab"]';

export function atajoDe(e: KeyboardEvent): Atajo | null {
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return null;
  const tecla = e.key.toLowerCase();
  // Con un modificador no se escribe nada: vale también en un campo y, la paleta, sobre un diálogo.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
    // En un teclado de otro alfabeto la tecla K no da una «k»: vale por su lugar.
    const letra = /^[a-z]$/.test(tecla) ? tecla : e.code.slice(3).toLowerCase();
    if (letra === "k") return "paleta";
    if (letra === "j" && !e.repeat && !document.querySelector(ENCIMA)) return "sugerir";
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return null;

  const atajo = POR_TECLA.get(tecla) ?? null;
  // «/» y «?» llevan Mayús en muchos teclados; una letra con Mayús no es el atajo.
  if (e.shiftKey && atajo !== "rapida" && atajo !== "ayuda") return null;
  if (e.repeat && atajo !== "siguiente" && atajo !== "anterior") return null;
  const destino = e.target instanceof Element ? e.target : null;
  if (destino?.closest(SE_ESCRIBE) || document.querySelector(ENCIMA)) return null;
  if (atajo === "abrir" && destino?.closest(CON_ENTER)) return null;
  return atajo;
}

/** Entre una tecla y la siguiente de quien viene escribiendo. */
const RAFAGA_MS = 1_500;

/** Reconoce lo que se venía escribiendo en un campo cuando el foco se fue solo: esas teclas no son atajos. Salir a propósito (Escape, Tab, el ratón) la corta. */
export function crearRafaga() {
  let hasta = 0;
  let anterior = "";
  return {
    cortar: () => void (hasta = 0),
    /** Con cada tecla. Devuelve si es la continuación de lo escrito, ya fuera del campo. */
    sigue(e: KeyboardEvent): boolean {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Shift" || e.key === "CapsLock") return false;
      const campo = e.target instanceof Element ? e.target.closest(SE_ESCRIBE) : null;
      const escribe = e.key.length === 1 || e.key === "Backspace" || e.key === "Dead" || e.isComposing || (e.key === "Enter" && (!campo || campo.matches("textarea")));
      const fuera = !campo && Date.now() < hasta;
      // «jj» y «kk» no son de ninguna palabra: quien las repite se está moviendo por la lista.
      const seMueve = fuera && (e.key === "j" || e.key === "k") && e.key === anterior;
      anterior = campo ? "" : e.key;
      if (seMueve) {
        hasta = 0;
        return false;
      }
      if (!escribe) hasta = 0;
      else if (campo || fuera) hasta = Date.now() + RAFAGA_MS;
      return fuera && escribe;
    },
  };
}

/** Escucha en toda la página mientras el componente esté montado. */
export function useAtajos(hacer: (atajo: Atajo) => void): void {
  const alTeclear = useEffectEvent((e: KeyboardEvent) => {
    const atajo = atajoDe(e);
    if (!atajo) return;
    // Ni la búsqueda del navegador, ni la letra en el campo al que se está yendo.
    e.preventDefault();
    hacer(atajo);
  });
  useEffect(() => {
    const rafaga = crearRafaga();
    const f = (e: KeyboardEvent) => {
      if (rafaga.sigue(e)) return e.preventDefault();
      alTeclear(e);
    };
    window.addEventListener("keydown", f);
    window.addEventListener("pointerdown", rafaga.cortar, true);
    return () => {
      window.removeEventListener("keydown", f);
      window.removeEventListener("pointerdown", rafaga.cortar, true);
    };
  }, []);
}
