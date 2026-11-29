import type { Empresa } from "./acciones";

/**
 * Las empresas que el selector del login ofrece: sólo donde la persona es `ADMIN`. El panel es del ADMIN; elegir
 * una empresa donde es `AGENTE` llevaría al panel y éste la rechazaría con 403 un segundo después de elegir.
 *
 * Si no es `ADMIN` en ninguna NO se filtra nada: entra igual y `/sin-acceso` le explica por qué no hay panel.
 * Ojo: la decisión contraria (filtrar siempre) parece más "segura" y no lo es. Un selector vacío no le dice nada
 * a nadie —un callejón sin salida que se lee como "se rompió"—; una pantalla que explica, sí.
 */
export function empresasParaElegir(empresas: Empresa[]): Empresa[] {
  const deAdmin = empresas.filter((e) => e.rol === "ADMIN");
  return deAdmin.length > 0 ? deAdmin : empresas;
}
