/** Toda ruta de `app/bandeja/api`, también una que se agregue mañana, mira de quién es la pantalla antes de llamar a la API. */
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/sesion", () => ({
  leerSesion: async () => ({ usuarioId: "u", tenantId: "e" }),
  adjuntarCredencial: async () => true,
}));

const AQUI = dirname(fileURLToPath(import.meta.url));
const ID = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
const METODOS = ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"];
/** Los parámetros que no son un id. */
const VALORES: Record<string, string> = { senal: "viendo", ruta: "contadores" };

type Manejador = (req: Request, contexto: { params: Promise<Record<string, string | string[]>> }) => Promise<Response>;
const archivos = readdirSync(AQUI, { recursive: true, encoding: "utf8" }).filter((a) => /(^|\/)route\.[jt]sx?$/.test(a));
const manejadores = (
  await Promise.all(
    archivos.map(async (archivo) => {
      const modulo = (await import(/* @vite-ignore */ join(AQUI, archivo))) as Record<string, Manejador>;
      return METODOS.filter((m) => m in modulo).map((metodo): [string, string, Manejador] => [metodo, dirname(archivo), modulo[metodo]]);
    }),
  )
).flat();

const fetchFalso = vi.fn();
beforeEach(() => {
  process.env.API_URL = "http://api.local/api/v1";
  fetchFalso.mockReset().mockImplementation(async () => Response.json({}));
  vi.stubGlobal("fetch", fetchFalso);
});

it("encuentra las rutas", () => {
  expect(archivos.length).toBeGreaterThanOrEqual(7);
  expect(new Set(manejadores.map(([, ruta]) => ruta)).size).toBe(archivos.length);
});

it.each(manejadores)("%s %s rechaza a otra persona y a otra empresa sin llamar a la API", async (metodo, ruta, manejar) => {
  const params: Record<string, string | string[]> = {};
  const camino = ruta.replace(/\[(\.\.\.)?(\w+)\]/g, (_, varios, nombre) => {
    const valor = VALORES[nombre] ?? ID;
    params[nombre] = varios ? [valor] : valor;
    return valor;
  });
  for (const persona of ["e:otra", "otra:u"]) {
    const req = new Request(`http://localhost/bandeja/api/${camino}?conversaciones=${ID}`, { method: metodo, headers: { "X-Bandeja": "1", "X-Bandeja-Persona": persona } });
    const r = await manejar(req, { params: Promise.resolve(params) });
    expect([r.status, r.headers.get("x-bandeja-otra-persona")]).toEqual([401, "1"]);
  }
  expect(fetchFalso).not.toHaveBeenCalled();
});
