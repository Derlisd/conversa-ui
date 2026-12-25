/** La hora del servidor. El reloj de la computadora puede estar mal: no se le cree para decidir si algo venció. */
let corrimiento = 0;

/** Con la cabecera `Date` de una respuesta (viene en segundos, y corresponde a algún momento entre que se pidió y llegó). */
export function sincronizarReloj(cabecera: string | null, pedido: number, recibido: number): void {
  const servidor = Date.parse(cabecera ?? "");
  if (!Number.isNaN(servidor)) corrimiento = servidor + 500 - (pedido + recibido) / 2;
}

/** Un momento del reloj de esta computadora, en hora del servidor. */
export const aHoraDelServidor = (local: number): number => local + corrimiento;
export const ahoraDelServidor = (): number => aHoraDelServidor(Date.now());
