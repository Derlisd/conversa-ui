import type { Empresa } from "./acciones";

/**
 * Las empresas que el selector del login ofrece: sólo donde la persona es `ADMIN`. El panel es del ADMIN; elegir
 * una empresa donde es `AGENTE` llevaría al panel y éste la rechazaría con 403 un segundo después de elegir.
 *
 * Si no es `ADMIN` en ninguna NO se filtra nada: entra igual y `/sin-acceso` le explica por qué no hay panel.
 * Ojo: la decisión contraria (filtrar siempre) parece más "segura" y no lo es. Un selector vacío no le dice nada
 * a nadie —un callejón sin salida que se lee como "se rompió"—; una pantalla que explica, sí.
 *
 * **Razón escrita de un cambio de comportamiento del login del OPERADOR** (regla 5: la consola del operador no cambia sin razón
 * escrita). Esta función se aplica antes de saber si la persona es operador (`es_operador` llega en el paso 2 del login, y el
 * JWT no lo lleva, ruling P2-G), así que le llega también a él. Lo que cambia: un operador con membresías MEZCLADAS (`ADMIN` en
 * una empresa, `AGENTE` en otra) antes veía el selector con las dos y ahora entra DIRECTO a la `ADMIN`, sin que nadie le diga
 * que había otra. La condición de la auto-entrada (`empresas.length === 1` sobre la lista ya filtrada) se queda así a propósito:
 * la alternativa —decidirla sobre la lista sin filtrar— le mostraría al CLIENTE un selector de una sola opción para cubrir un
 * caso que hoy no existe. Es aceptable porque los operadores de hoy tienen UNA sola membresía (el operador sembrado,
 * `e2e/entrar.spec.ts`: "tiene UNA sola membresía y es operador"), y el caso mezclado lo afirma `app/entrar/acciones.test.ts`
 * ("con una ADMIN y una AGENTE no pregunta"). Si un día hay operadores con membresías mezcladas, esto se revisa.
 */
export function empresasParaElegir(empresas: Empresa[]): Empresa[] {
  const deAdmin = empresas.filter((e) => e.rol === "ADMIN");
  return deAdmin.length > 0 ? deAdmin : empresas;
}
