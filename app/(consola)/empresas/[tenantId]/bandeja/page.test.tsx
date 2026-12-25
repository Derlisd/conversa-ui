import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ leerEmpresa: vi.fn(), leerBandeja: vi.fn(), leerModoBandeja: vi.fn() }));
vi.mock("@/lib/operador", () => mocks);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("./modo", () => ({ ModoDeLaBandeja: ({ actual }: { actual: { modo: string; sin_tope?: boolean } }) => <p>Dónde atiende {actual.modo} {String(actual.sin_tope)}</p> }));
vi.mock("./enlace", () => ({ GenerarEnlace: ({ email }: { email: string }) => <button>Generar enlace de ingreso {email}</button> }));

import BandejaDeEmpresa from "./page";

const T = "11111111-1111-4111-8111-111111111111";
const pantalla = async () => renderToStaticMarkup(await BandejaDeEmpresa({ params: Promise.resolve({ tenantId: T }) }));
const texto = (h: string) => h.replace(/<[^>]*>/g, " ");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerEmpresa.mockResolvedValue({ id: T, nombre: "Cliente SA" });
  mocks.leerModoBandeja.mockResolvedValue(null);
});

describe("pantalla Bandeja", () => {
  it("dónde atiende va aparte de la conexión con Chatwoot, también si esa integración está apagada", async () => {
    mocks.leerBandeja.mockResolvedValue({ habilitada: false, cuenta_creada: false, administradores: [] });
    mocks.leerModoBandeja.mockResolvedValue({ modo: "CONECTA", sin_tope: true });
    const t = texto(await pantalla());
    expect(t).toContain("Dónde atiende CONECTA true");
    expect(t).toContain("Conexión con Chatwoot");
    expect(mocks.leerModoBandeja).toHaveBeenCalledWith(T);
  });

  it("si no se pudo leer dónde atiende, lo dice con cómo reintentar y el resto se ve igual", async () => {
    mocks.leerBandeja.mockResolvedValue({ habilitada: true, cuenta_creada: true, administradores: [] });
    mocks.leerModoBandeja.mockResolvedValue("NO_SE_PUDO_LEER");
    const t = texto(await pantalla());
    expect(t).toContain("No pudimos leer dónde atiende esta empresa");
    expect(t).toContain("Reintentar");
    expect(t).toContain("Conexión con Chatwoot");
    expect(t).toContain("La cuenta de la bandeja de esta empresa existe.");
  });

  it("con una API que no lo tiene, la pantalla queda como antes", async () => {
    mocks.leerBandeja.mockResolvedValue({ habilitada: false, cuenta_creada: false, administradores: [] });
    expect(texto(await pantalla())).not.toContain("Dónde atiende");
  });

  it("con la integración apagada lo dice y no lista nada", async () => {
    mocks.leerBandeja.mockResolvedValue({ habilitada: false, cuenta_creada: false, administradores: [{ usuario_id: "u", email: "a@x.com", en_chatwoot: true }] });
    const t = texto(await pantalla());
    expect(t).toContain("La bandeja no está habilitada en este servidor.");
    expect(t).not.toContain("a@x.com");
  });

  it("sin cuenta todavía lo dice y no ofrece enlaces", async () => {
    mocks.leerBandeja.mockResolvedValue({ habilitada: true, cuenta_creada: false, administradores: [{ usuario_id: "u", email: "a@x.com", en_chatwoot: true }] });
    const h = await pantalla();
    expect(texto(h)).toContain("todavía no se creó");
    expect(h).not.toContain("Generar enlace");
  });

  it("con cuenta: botón sólo para los ADMIN que ya están en Chatwoot", async () => {
    mocks.leerBandeja.mockResolvedValue({
      habilitada: true,
      cuenta_creada: true,
      administradores: [
        { usuario_id: "u1", email: "dentro@x.com", en_chatwoot: true },
        { usuario_id: "u2", email: "fuera@x.com", en_chatwoot: false },
      ],
    });
    const h = await pantalla();
    expect(h).toContain("Generar enlace de ingreso dentro@x.com");
    expect(h).not.toContain("Generar enlace de ingreso fuera@x.com");
    expect(texto(h)).toContain("fuera@x.com");
    expect(texto(h)).toContain("Sin acceso todavía");
  });

  it("una empresa que no está en la lista del operador da 404 sin pedir la bandeja", async () => {
    mocks.leerEmpresa.mockRejectedValue(new Error("NOT_FOUND"));
    await expect(pantalla()).rejects.toThrow("NOT_FOUND");
    expect(mocks.leerBandeja).not.toHaveBeenCalled();
  });
});
