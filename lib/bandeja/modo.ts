/** La API rechazó algo porque la bandeja cambió de modo o dejó de estar habilitada: lo decide de nuevo el servidor. */
const CODIGOS = ["BANDEJA_EN_MODO_CHATWOOT", "BANDEJA_SOLO_ADMIN"];

const oyentes = new Set<() => void>();

export const esCambioDeModo = (codigo: string | null | undefined): boolean => CODIGOS.includes(codigo ?? "");

/** Lo llama `pedir` con cada error, así vale para cualquier acción de la pantalla. */
export function avisarModo(codigo: string | null): void {
  if (esCambioDeModo(codigo)) oyentes.forEach((f) => f());
}

export function alCambiarModo(f: () => void): () => void {
  oyentes.add(f);
  return () => void oyentes.delete(f);
}
