import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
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
vi.mock("@/lib/sesion", () => ({ leerSesion: async () => ({ tenantId: "e", usuarioId: "u" }) }));

import { ErrorApi } from "@/lib/api";
import Etiquetas from "./etiquetas/page";
import General from "./page";
import Panel from "./panel/page";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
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

/** Los elementos de lo que devuelve una página, sin dibujarla. */
const elementos = (n: ReactNode): ReactElement<{ children?: ReactNode }>[] => Children.toArray(n).flatMap((e) => (isValidElement<{ children?: ReactNode }>(e) ? [e, ...elementos(e.props.children)] : []));

describe("cada pantalla dice para quién se dibujó", () => {
  it.each([
    ["general", () => General()],
    ["etiquetas", () => Etiquetas({ searchParams })],
    ["resultados", () => Resultados({ searchParams })],
    ["respuestas", () => Respuestas({ searchParams })],
    ["vistas", () => Vistas({ searchParams })],
    ["panel", () => Panel()],
  ])("%s", async (_, abrir) => {
    mocks.apiFetch.mockImplementation(async (ruta: string) => (ruta === "/bandeja/equipos" ? [] : { items: [], tarjetas: [], total: 0, pagina: 1, tamanio: 20 }));
    const pantalla = elementos(await abrir()).find((e) => e.type === PantallaDeLaPersona);
    expect(pantalla).toBeTruthy();
    const dibujada = await PantallaDeLaPersona({ children: null });
    expect([dibujada.key, dibujada.props.persona]).toEqual(["e:u", "e:u"]);
  });
});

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
