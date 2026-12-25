import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (d: string) => {
    throw new Error(`REDIRECT ${d}`);
  },
  unstable_rethrow: vi.fn(),
  useRouter: () => ({}),
  usePathname: () => "",
}));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: async () => ({ exp: 1 }) }));

import { ErrorApi } from "@/lib/api";
import Etiquetas from "./etiquetas/page";
import General from "./page";
import Panel from "./panel/page";
import Respuestas from "./respuestas/page";
import Resultados from "./resultados/page";
import { SoloAdmin } from "./solo-admin";
import Vistas from "./vistas/page";

/** Como un AGENTE: los catálogos se le dejan leer, los ajustes no. */
beforeEach(() => {
  vi.clearAllMocks();
  mocks.apiFetch.mockImplementation(async (ruta: string) => {
    if (ruta === "/bandeja/ajustes") throw new ErrorApi(403, null, ruta);
    return { items: [], total: 0, pagina: 1, tamanio: 20 };
  });
});

const searchParams = Promise.resolve({});

describe("un AGENTE no entra a los ajustes", () => {
  it.each([
    ["general", () => General()],
    ["etiquetas", () => Etiquetas({ searchParams })],
    ["resultados", () => Resultados({ searchParams })],
    ["respuestas", () => Respuestas({ searchParams })],
    ["vistas", () => Vistas({ searchParams })],
    ["panel", () => Panel()],
    ["el marco", () => SoloAdmin({ children: null })],
  ])("%s va a /sin-acceso sin leer nada más", async (_, abrir) => {
    await expect(abrir()).rejects.toThrow("REDIRECT /sin-acceso");
    expect(mocks.apiFetch.mock.calls.map((c) => c[0])).toEqual(["/bandeja/ajustes"]);
  });
});
