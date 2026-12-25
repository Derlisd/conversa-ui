/**
 * Las conversaciones que esta persona acaba de tocar, en esta pestaña o en otra: sus eventos vuelven por la conexión en vivo y no hay
 * que avisarle de lo que hizo ella. Se anotan al pedir, porque el evento puede llegar antes que la respuesta.
 */
import { olvidarConLaPersona } from "./persona";

const VALE_MS = 15_000;
const CANAL = "bandeja-propias";
const hasta = new Map<string, number>();
let canal: BroadcastChannel | null = null;
olvidarConLaPersona(() => hasta.clear());

function anotar(ids: string[]) {
  const ahora = Date.now();
  for (const [id, vence] of hasta) if (vence <= ahora) hasta.delete(id);
  for (const id of ids) hasta.set(id, ahora + VALE_MS);
}

export function anotarPropias(ruta: string, cuerpo?: unknown): void {
  // Preguntar qué pasó con un envío, o pedirle algo a la IA, no cambia nada: no calla avisos.
  const id = /\/(?:comprobar|brief|borrador)$/.test(ruta) ? undefined : /^conversaciones\/([^/]+)/.exec(ruta)?.[1];
  const masivas = ruta === "masivo" ? (cuerpo as { ids?: string[] } | undefined)?.ids : undefined;
  const ids = id ? [id] : (masivas ?? []);
  if (!ids.length) return;
  anotar(ids);
  canal?.postMessage(ids);
}

export function accionesPropias(): ReadonlySet<string> {
  const ahora = Date.now();
  return new Set([...hasta].flatMap(([id, vence]) => (vence > ahora ? [id] : [])));
}

/** Se entera de lo que esta persona hace en sus otras pestañas. */
export function compartirPropias(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const propio = new BroadcastChannel(CANAL);
  propio.onmessage = (e: MessageEvent<string[]>) => anotar(e.data);
  canal = propio;
  return () => {
    propio.close();
    if (canal === propio) canal = null;
  };
}
