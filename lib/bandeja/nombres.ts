/** Los nombres detrás de los ids que traen los eventos del hilo. Se leen una vez por sesión de la pantalla y se comparten. */
import { pedir } from "./cliente";
import type { Equipo, Etiqueta, Paginado, Persona, ResultadoCierre } from "./tipos";

export type ClaseNombre = "personas" | "equipos" | "resultados" | "etiquetas";
export type IdsPorClase = Partial<Record<ClaseNombre, string[]>>;
export type Nombres = {
  suscribir(avisar: () => void): () => void;
  version(): number;
  /** `null`: ya no existe. `undefined`: todavía no se sabe. */
  nombre(clase: ClaseNombre, id: string): string | null | undefined;
  /** Trae los catálogos que hagan falta para esos ids. Nunca lanza: lo que falla se reintenta la próxima vez. */
  asegurar(ids: IdsPorClase): Promise<void>;
};

const TAMANIO = 100;
const PAGINAS = 20;

async function leerTodos(clase: ClaseNombre): Promise<[string, string][]> {
  if (clase === "equipos") return (await pedir<Equipo[]>("equipos")).map((e) => [e.id, e.nombre]);
  const pares: [string, string][] = [];
  for (let n = 1; n <= PAGINAS; n++) {
    const { items, total } = await pedir<Paginado<Persona | Etiqueta | ResultadoCierre>>(clase, { consulta: new URLSearchParams({ pagina: String(n), tamanio: String(TAMANIO) }) });
    pares.push(...items.map((x): [string, string] => ["usuario_id" in x ? x.usuario_id : x.id, x.nombre]));
    if (!items.length || pares.length >= total) break;
  }
  return pares;
}

export function crearNombres(): Nombres {
  const conocidos = new Map<string, string>();
  /** Se buscaron y no estaban. */
  const ausentes = new Set<string>();
  const enCurso = new Map<ClaseNombre, Promise<void>>();
  const oyentes = new Set<() => void>();
  let version = 0;
  const llave = (clase: ClaseNombre, id: string) => `${clase}:${id}`;

  async function asegurarClase(clase: ClaseNombre, ids: string[]): Promise<void> {
    const faltan = () => ids.filter((id) => !conocidos.has(llave(clase, id)) && !ausentes.has(llave(clase, id)));
    if (!faltan().length) return;
    let lectura = enCurso.get(clase);
    if (!lectura) {
      lectura = leerTodos(clase)
        .then((pares) => pares.forEach(([id, nombre]) => conocidos.set(llave(clase, id), nombre)))
        .finally(() => enCurso.delete(clase));
      enCurso.set(clase, lectura);
    }
    await lectura;
    for (const id of faltan()) ausentes.add(llave(clase, id));
    version++;
    oyentes.forEach((f) => f());
  }

  return {
    suscribir(avisar) {
      oyentes.add(avisar);
      return () => oyentes.delete(avisar);
    },
    version: () => version,
    nombre: (clase, id) => conocidos.get(llave(clase, id)) ?? (ausentes.has(llave(clase, id)) ? null : undefined),
    async asegurar(ids) {
      await Promise.allSettled(Object.entries(ids).map(([clase, lista]) => asegurarClase(clase as ClaseNombre, lista)));
    },
  };
}
