import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Los mapeos y las guardas de `acciones.ts`, con `apiFetch` simulado y VALORES INVENTADOS.
 * Lo de acá no necesita un navegador ni la API, y a diferencia del e2e no corre con credenciales
 * reales: un fallo puede imprimir lo que quiera.
 */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { altaCanal, leerVerifyToken, renovarCredenciales } from "./acciones";

const TENANT = "11111111-1111-4111-8111-111111111111";
const CANAL = "22222222-2222-4222-8222-222222222222";
const TOKEN_INVENTADO = "token-inventado-AAAA";
const SECRETO_INVENTADO = "secreto-inventado-BBBB";

const formulario = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const altaMeta = {
  tenant_id: TENANT,
  tipo: "WHATSAPP",
  proveedor: "META_CLOUD",
  identificador: "+595981000000",
  identificador_externo: "1234567890",
  cred_access_token: TOKEN_INVENTADO,
  cred_app_secret: SECRETO_INVENTADO,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("alta de canal", () => {
  it("manda tipo, proveedor y credenciales, y va a la lista con ?alta=1", async () => {
    mocks.apiFetch.mockResolvedValue({ id: CANAL });
    await expect(altaCanal({}, formulario(altaMeta))).rejects.toThrow(`REDIRECT /empresas/${TENANT}/canales?alta=1`);
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/canales`);
    expect(JSON.parse(init.body)).toEqual({
      tipo: "WHATSAPP",
      proveedor: "META_CLOUD",
      identificador: "+595981000000",
      identificador_externo: "1234567890",
      credenciales: { access_token: TOKEN_INVENTADO, app_secret: SECRETO_INVENTADO },
    });
  });

  it("un proveedor que no corresponde al tipo se rechaza SIN llamar a la API", async () => {
    const estado = await altaCanal({}, formulario({ ...altaMeta, tipo: "EMAIL" }));
    expect(estado.error).toBe("META_CLOUD no es un proveedor válido para un canal de tipo EMAIL.");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un error no devuelve ninguna credencial, ni siquiera tipeada", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { message: "CUERPO-CRUDO", token: SECRETO_INVENTADO }, "/x"));
    const estado = await altaCanal({}, formulario(altaMeta));
    const volcado = JSON.stringify(estado);
    expect(volcado.includes(TOKEN_INVENTADO) || volcado.includes(SECRETO_INVENTADO) || volcado.includes("CUERPO-CRUDO")).toBe(false);
    expect(estado.error).toBe("No pudimos dar de alta el canal ahora. Probá de nuevo en un momento.");
    // Lo no secreto sí vuelve, para no reescribirlo.
    expect(estado.valores?.identificador_externo).toBe("1234567890");
  });

  it.each([
    [409, "Ya existe un canal con ese identificador externo (puede ser de otra empresa)."],
    [400, "La API rechazó los datos: revisá que el proveedor corresponda al tipo y que no falte ningún dato."],
  ])("un %i de la API tiene mensaje propio", async (status, mensaje) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, {}, "/x"));
    expect((await altaCanal({}, formulario(altaMeta))).error).toBe(mensaje);
  });

  it("META_CLOUD exige el phone_number_id; y todas las credenciales", async () => {
    expect((await altaCanal({}, formulario({ ...altaMeta, identificador_externo: "" }))).error).toContain("phone_number_id");
    expect((await altaCanal({}, formulario({ ...altaMeta, cred_app_secret: "  " }))).error).toContain("«App secret»");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un tenant que no es UUID no llega a la ruta de la API", async () => {
    const estado = await altaCanal({}, formulario({ ...altaMeta, tenant_id: "../../auth" }));
    expect(estado.error).toBe("Esa empresa no existe.");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("sin sesión viva va a /entrar antes de llamar a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(altaCanal({}, formulario(altaMeta))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("renovar credenciales", () => {
  const datos = { tenant_id: TENANT, canal_id: CANAL, proveedor: "META_CLOUD", cred_access_token: TOKEN_INVENTADO, cred_app_secret: SECRETO_INVENTADO };

  it("PUT con las credenciales; el estado de éxito no repite nada de lo mandado", async () => {
    mocks.apiFetch.mockResolvedValue(undefined); // 204 sin cuerpo
    const estado = await renovarCredenciales({}, formulario(datos));
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/canales/${CANAL}/credenciales`);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ credenciales: { access_token: TOKEN_INVENTADO, app_secret: SECRETO_INVENTADO } });
    expect(estado).toEqual({ hecho: true });
  });

  it("un canal de otra empresa (404 de la API) dice que no existe: nunca 403 ni un cruce", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, {}, "/x"));
    expect((await renovarCredenciales({}, formulario(datos))).error).toBe("Ese canal ya no existe en esta empresa.");
  });

  it("SMTP valida el puerto antes de mandar", async () => {
    const smtp = { tenant_id: TENANT, canal_id: CANAL, proveedor: "SMTP", cred_smtp_host: "h", cred_smtp_port: "99999", cred_smtp_user: "u", cred_smtp_pass: SECRETO_INVENTADO, cred_smtp_from: "f@x.com" };
    expect((await renovarCredenciales({}, formulario(smtp))).error).toContain("puerto");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un error de la API no vuelca el cuerpo ni lo tipeado", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { eco: SECRETO_INVENTADO }, "/x"));
    const estado = await renovarCredenciales({}, formulario(datos));
    expect(JSON.stringify(estado).includes(SECRETO_INVENTADO)).toBe(false);
  });
});

describe("verify token", () => {
  const datos = { tenant_id: TENANT, canal_id: CANAL };

  it("lo devuelve tal cual lo dio su endpoint propio", async () => {
    mocks.apiFetch.mockResolvedValue({ webhook_verify_token: TOKEN_INVENTADO });
    expect(await leerVerifyToken({}, formulario(datos))).toEqual({ token: TOKEN_INVENTADO });
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/operador/empresas/${TENANT}/canales/${CANAL}/verify-token`);
  });

  it("un canal sin token (null) no inventa uno", async () => {
    mocks.apiFetch.mockResolvedValue({ webhook_verify_token: null });
    expect(await leerVerifyToken({}, formulario(datos))).toEqual({ token: null });
  });

  it("un canal ajeno da 'no existe', sin el cuerpo", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "CUERPO" }, "/x"));
    expect(await leerVerifyToken({}, formulario(datos))).toEqual({ error: "Ese canal ya no existe en esta empresa." });
  });
});
