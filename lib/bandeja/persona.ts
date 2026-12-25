/**
 * De quién es la pantalla. Lo que queda en memoria (borradores, avisos pendientes) sobrevive a salir y volver a entrar sin recargar
 * la página: con otra persona se olvida, y las preferencias guardadas en el navegador son de cada una.
 */
let actual: string | null = null;
const alCambiar = new Set<() => void>();

export const personaActual = (): string | null => actual;

/** `f` olvida lo que ese módulo tenga de la persona anterior. */
export function olvidarConLaPersona(f: () => void): void {
  alCambiar.add(f);
}

/** Antes de dibujar nada de ella. */
export function usarPersona(yo: string): void {
  // En el servidor la memoria es de todos.
  if (typeof window === "undefined" || yo === actual) return;
  const otra = actual !== null;
  actual = yo;
  if (otra) alCambiar.forEach((f) => f());
}
