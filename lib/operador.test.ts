import { beforeEach, describe, expect, it, vi } from "vitest";

/** Ruling P2-G: el mapeo 404 -> /mi-empresa (el panel) es puro; se prueba sin gastar un login. */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: mocks.apiFetch,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { leerConsulta } from "./listado";
import { darDeBajaWebhook, generarEnlaceDeBandeja, leerBandeja, leerCanales, leerConsumoLista, leerEmpresa, leerEmpresasPagina, leerEntregas, leerFilaTablero, leerModoBandeja, leerPersonas, leerTablero, leerTableroPagina, leerWebhooksSalientes } from "./operador";

beforeEach(() => vi.clearAllMocks());

describe("leerTablero", () => {
  it("un 404 con sesión viva manda al panel de su empresa (ya no a /sin-acceso: el panel decide si es AGENTE)", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/operador/tablero"));
    await expect(leerTablero()).rejects.toThrow("REDIRECT /mi-empresa");
  });

  it("un 429 (throttle de /operador/*) manda a /limite, que lo nombra, y no a la pantalla genérica de error", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(429, null, "/operador/tablero"));
    await expect(leerTablero()).rejects.toThrow("REDIRECT /limite");
  });

  it.each([401, 500])("un %i NO es 'sin acceso': se propaga para que la pantalla diga que falló", async (status) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, null, "/operador/tablero"));
    await expect(leerTablero()).rejects.toMatchObject({ status });
  });

  it("un error que no es de la API (red caída) se propaga tal cual", async () => {
    mocks.apiFetch.mockRejectedValue(new TypeError("fetch failed"));
    await expect(leerTablero()).rejects.toThrow("fetch failed");
  });

  it("P2-I: pide el MES CALENDARIO (desde el día 1 de Asunción hasta ahora), no 30 días móviles", async () => {
    mocks.apiFetch.mockResolvedValue([{ id: "x" }]);
    const ahora = new Date("2026-11-28T15:00:00.000Z");
    await expect(leerTablero(ahora)).resolves.toEqual([{ id: "x" }]);
    const ruta = new URL(mocks.apiFetch.mock.calls[0][0], "http://x");
    expect(ruta.pathname).toBe("/operador/tablero");
    expect(ruta.searchParams.get("desde")).toBe("2026-11-01T03:00:00.000Z");
    expect(ruta.searchParams.get("hasta")).toBe("2026-11-28T15:00:00.000Z");
  });
});

describe("leerFilaTablero", () => {
  it("pide sólo la fila de ESA empresa (tenant_id), con el rango del mes, y la devuelve", async () => {
    mocks.apiFetch.mockResolvedValue([{ id: "x" }]);
    const ahora = new Date("2026-11-28T15:00:00.000Z");
    await expect(leerFilaTablero("x", ahora)).resolves.toEqual({ id: "x" });
    const ruta = new URL(mocks.apiFetch.mock.calls[0][0], "http://x");
    expect(ruta.pathname).toBe("/operador/tablero");
    expect(ruta.searchParams.get("tenant_id")).toBe("x");
    expect(ruta.searchParams.get("desde")).toBe("2026-11-01T03:00:00.000Z");
  });

  it("si la API no la trae, null", async () => {
    mocks.apiFetch.mockResolvedValue([]);
    await expect(leerFilaTablero("x")).resolves.toBeNull();
  });
});

const EMPRESA = "11111111-1111-4111-8111-111111111111";
const WEBHOOK = "22222222-2222-4222-8222-222222222222";

describe("leerWebhooksSalientes", () => {
  it("pide los webhooks de ESA empresa y devuelve lo que la API dijo", async () => {
    const filas = [{ id: WEBHOOK, url: "https://x.example.com/h", eventos: [], activo: true, creado_en: "2026-11-28T10:00:00.000Z", entregas: { pendientes: 1, rendidas: 2, canceladas: 3 } }];
    mocks.apiFetch.mockResolvedValue(filas);
    await expect(leerWebhooksSalientes(EMPRESA)).resolves.toEqual(filas);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${EMPRESA}/webhooks-salientes`);
  });

  it("un 404 es de recurso concreto: da notFound, NO manda a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "x"));
    await expect(leerWebhooksSalientes(EMPRESA)).rejects.toThrow("NOT_FOUND");
  });

  it("un 429 manda a /limite", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(429, null, "x"));
    await expect(leerWebhooksSalientes(EMPRESA)).rejects.toThrow("REDIRECT /limite");
  });
});

describe("darDeBajaWebhook", () => {
  it("hace POST a la baja de ESE webhook de ESA empresa con el motivo, y devuelve las entregas canceladas", async () => {
    mocks.apiFetch.mockResolvedValue({ entregas_canceladas: 7 });
    await expect(darDeBajaWebhook(EMPRESA, WEBHOOK, "el cliente cerró su endpoint")).resolves.toEqual({ entregas_canceladas: 7 });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${EMPRESA}/webhooks-salientes/${WEBHOOK}/baja`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ motivo: "el cliente cerró su endpoint" });
  });

  it("un error de la API se propaga con su status (la acción decide qué decir)", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, null, "x"));
    await expect(darDeBajaWebhook(EMPRESA, WEBHOOK, "abc")).rejects.toMatchObject({ status: 400 });
  });
});

describe("leerBandeja", () => {
  it("pide la bandeja de ESA empresa y devuelve lo que la API dijo", async () => {
    const cuerpo = { habilitada: true, cuenta_creada: true, administradores: [] };
    mocks.apiFetch.mockResolvedValue(cuerpo);
    await expect(leerBandeja(EMPRESA)).resolves.toEqual(cuerpo);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${EMPRESA}/bandeja`);
  });
  it("un 404 es una empresa que no existe (not found), no un redirect al panel", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "x"));
    await expect(leerBandeja(EMPRESA)).rejects.toThrow("NOT_FOUND");
  });
  it("un 429 va a /limite y un 500 se propaga", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(429, null, "x"));
    await expect(leerBandeja(EMPRESA)).rejects.toThrow("REDIRECT /limite");
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, null, "x"));
    await expect(leerBandeja(EMPRESA)).rejects.toMatchObject({ status: 500 });
  });
});

describe("generarEnlaceDeBandeja", () => {
  it("POST con el usuario_id en el cuerpo, y el error se propaga con su status", async () => {
    mocks.apiFetch.mockResolvedValue({ url: "https://x.example/l" });
    await expect(generarEnlaceDeBandeja(EMPRESA, WEBHOOK)).resolves.toEqual({ url: "https://x.example/l" });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${EMPRESA}/bandeja/enlaces`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ usuario_id: WEBHOOK });
    mocks.apiFetch.mockRejectedValue(new ErrorApi(502, null, "x"));
    await expect(generarEnlaceDeBandeja(EMPRESA, WEBHOOK)).rejects.toMatchObject({ status: 502 });
  });
});

const T = "11111111-1111-4111-8111-111111111111";

describe("lecturas paginadas del operador", () => {
  it("leerEmpresasPagina manda la consulta saneada (filtros, orden, página) y devuelve el sobre", async () => {
    mocks.apiFetch.mockResolvedValue({ items: [], total: 0, pagina: 2, tamanio: 50 });
    const consulta = leerConsulta({ q: "ana", pagina: "2", tamanio: "50", orden: "nombre", dir: "desc", estado: "SUSPENDIDO" }, { ordenes: ["nombre"], filtros: { estado: ["ACTIVO", "SUSPENDIDO"] } });
    await leerEmpresasPagina(consulta);
    expect(mocks.apiFetch).toHaveBeenCalledWith("/operador/empresas?pagina=2&tamanio=50&q=ana&orden=nombre&dir=desc&estado=SUSPENDIDO");
  });

  it("si la API contesta el arreglo viejo, lo pagina acá", async () => {
    mocks.apiFetch.mockResolvedValue(Array.from({ length: 30 }, (_, i) => ({ id: String(i) })));
    const r = await leerEmpresasPagina(leerConsulta({}));
    expect(r.items).toHaveLength(20);
    expect(r.total).toBe(30);
  });

  it("un 404 de la colección manda al panel (no es operadora)", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/operador/consumo"));
    await expect(leerConsumoLista(leerConsulta({}))).rejects.toThrow("REDIRECT /mi-empresa");
  });

  it("leerTableroPagina agrega el rango del mes", async () => {
    mocks.apiFetch.mockResolvedValue({ items: [], total: 0, pagina: 1, tamanio: 20 });
    await leerTableroPagina(leerConsulta({ q: "x" }), new Date("2026-12-08T15:00:00Z"));
    const ruta = mocks.apiFetch.mock.calls[0][0] as string;
    expect(ruta).toContain("/operador/tablero?pagina=1&tamanio=20&q=x&desde=");
    expect(ruta).toContain("&hasta=2026-12-08T15%3A00%3A00.000Z");
  });

  it("leerPersonas va a la empresa y un 404 es notFound (recurso concreto)", async () => {
    mocks.apiFetch.mockResolvedValue({ items: [], total: 0, pagina: 1, tamanio: 20 });
    await leerPersonas(T, leerConsulta({ rol: "ADMIN" }, { filtros: { rol: ["ADMIN", "AGENTE"] } }));
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/personas?pagina=1&tamanio=20&rol=ADMIN`);
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "x"));
    await expect(leerPersonas(T, leerConsulta({}))).rejects.toThrow("NOT_FOUND");
  });

  it("leerEmpresa: un id que no es UUID es 404 sin llamar a la API; un 404 de la API también", async () => {
    await expect(leerEmpresa("../x")).rejects.toThrow("NOT_FOUND");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "x"));
    await expect(leerEmpresa(T)).rejects.toThrow("NOT_FOUND");
  });

  it("leerCanales pide el estado; leerEntregas manda endpoint y días", async () => {
    mocks.apiFetch.mockResolvedValue([]);
    await leerCanales(T, "baja");
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/canales?estado=baja`);
    mocks.apiFetch.mockResolvedValue({ filas: [], total: 0 });
    await leerEntregas(T, { pagina: 1, webhookId: "w1", desde: "2026-12-01T03:00:00.000Z", hasta: "2026-12-02T02:59:59.999Z" });
    const ruta = mocks.apiFetch.mock.calls.at(-1)![0] as string;
    expect(ruta).toContain("webhook_id=w1");
    expect(ruta).toContain("desde=2026-12-01T03%3A00%3A00.000Z");
    expect(ruta).toContain("hasta=2026-12-02T02%3A59%3A59.999Z");
    await leerEntregas(T, { pagina: 1 });
    expect(mocks.apiFetch.mock.calls.at(-1)![0] as string).not.toContain("webhook_id");
  });
});

describe("leerModoBandeja", () => {
  it("lee dónde atiende la empresa", async () => {
    mocks.apiFetch.mockResolvedValue({ modo: "CONECTA", sin_tope: true });
    await expect(leerModoBandeja("e1")).resolves.toEqual({ modo: "CONECTA", sin_tope: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith("/operador/empresas/e1/bandeja/modo");
  });

  it("una API que todavía no tiene la ruta (404), o un modo que no se conoce, es que no hay nada para mostrar", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "x"));
    await expect(leerModoBandeja("e1")).resolves.toBeNull();
    mocks.apiFetch.mockResolvedValue({ modo: "OTRO" });
    await expect(leerModoBandeja("e1")).resolves.toBeNull();
  });

  it("cualquier otro error, también sin red, es que no se pudo leer; la sesión vencida se propaga y el 429 va a /limite", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, null, "x"));
    await expect(leerModoBandeja("e1")).resolves.toBe("NO_SE_PUDO_LEER");
    mocks.apiFetch.mockRejectedValue(new TypeError("fetch failed"));
    await expect(leerModoBandeja("e1")).resolves.toBe("NO_SE_PUDO_LEER");
    mocks.apiFetch.mockRejectedValue(new ErrorApi(401, null, "x"));
    await expect(leerModoBandeja("e1")).rejects.toMatchObject({ status: 401 });
    mocks.apiFetch.mockRejectedValue(new ErrorApi(429, null, "x"));
    await expect(leerModoBandeja("e1")).rejects.toThrow("REDIRECT /limite");
  });
});
