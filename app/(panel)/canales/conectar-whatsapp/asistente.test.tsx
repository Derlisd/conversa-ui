// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "@/lib/api";
import { fallaDeAlta } from "@/lib/falla-de-alta-whatsapp";
import { ProveedorPersona } from "../../persona";

const mocks = vi.hoisted(() => ({ buscar: vi.fn(), conectar: vi.fn() }));
vi.mock("./acciones", () => ({ buscarNumerosAction: mocks.buscar, conectarNumeroAction: mocks.conectar }));
const { Asistente } = await import("./asistente");

const pantalla = () => render(<ProveedorPersona persona="e:u"><Asistente /></ProveedorPersona>);
const tocar = (nombre: RegExp | string) => fireEvent.click(screen.getByRole("button", { name: nombre }));
const titulo = () => screen.getByRole("heading", { level: 2 }).textContent;
const NUMERO = { waba_id: "1", phone_number_id: "2", telefono: "+595981123456", nombre: "Tienda", verificado: true, registrado: false };

function hastaConectar() {
  tocar(/Uno nuevo/);
  for (let i = 0; i < 4; i++) tocar(/Ya está, continuar/);
  fireEvent.change(screen.getByLabelText(/Identificador de acceso/), { target: { value: "EAA-secreto" } });
  tocar("Continuar");
  fireEvent.change(screen.getByLabelText(/Clave secreta/), { target: { value: "clave-xyz" } });
  tocar("Continuar");
}

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  mocks.buscar.mockReset();
  mocks.conectar.mockReset();
});
afterEach(cleanup);

describe("asistente para conectar WhatsApp", () => {
  it("solo quien ya usa el número en WhatsApp ve el paso de sacarlo del celular", () => {
    pantalla();
    tocar(/Ya lo uso en WhatsApp/);
    expect(titulo()).toContain("Sacá el número");
    tocar(/Atrás/);
    tocar(/Uno nuevo/);
    expect(titulo()).toContain("Tené tu negocio");
  });

  it("recuerda el paso al volver, pero nunca guarda el identificador ni la clave", () => {
    const { unmount } = pantalla();
    hastaConectar();
    expect(titulo()).toBe("Elegí tu número");
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/EAA-secreto|clave-xyz/);
    unmount();
    pantalla();
    expect(titulo()).toBe("Elegí tu número");
    expect(screen.getByText(/no guardamos el identificador/)).toBeTruthy();
    tocar("Pegar los datos");
    expect(titulo()).toContain("identificador de acceso");
  });

  it("busca, elige solo el único número, pide el PIN y conecta", async () => {
    mocks.buscar.mockResolvedValue({ numeros: [NUMERO] });
    mocks.conectar.mockResolvedValue({ conectado: { telefono: NUMERO.telefono, nombre_verificado: "Tienda", avisos: [], avisos_listos: true, configurar: null } });
    pantalla();
    hastaConectar();
    tocar("Buscar mis números");
    const boton = await screen.findByRole("button", { name: "Conectar este número" });
    expect((boton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/PIN de 6 números/), { target: { value: "12a3456" } });
    fireEvent.click(boton);
    await screen.findByText(/Conectado: \+595981123456/);
    expect(mocks.conectar).toHaveBeenCalledWith("e:u", { access_token: "EAA-secreto", app_secret: "clave-xyz", waba_id: "1", phone_number_id: "2", pin: "123456" });
    expect(screen.queryByText(/Token de verificación/)).toBeNull();
  });

  it("un error dice qué pasó y lleva al paso donde se arregla", async () => {
    mocks.buscar.mockResolvedValue({ error: "Todavía no tiene ningún número.", paso: "numero" });
    pantalla();
    hastaConectar();
    tocar("Buscar mis números");
    fireEvent.click(await screen.findByRole("button", { name: "Llevame a ese paso" }));
    expect(titulo()).toBe("Agregá tu número");
  });

  it("si Meta no deja configurar los avisos, muestra qué pegar y no dice que quedó listo", async () => {
    mocks.buscar.mockResolvedValue({ numeros: [{ ...NUMERO, registrado: true }] });
    mocks.conectar.mockResolvedValue({ conectado: { telefono: NUMERO.telefono, nombre_verificado: null, avisos: [], avisos_listos: false, configurar: { url: "https://c.example/wa", token: "cvwh_1" } } });
    pantalla();
    hastaConectar();
    tocar("Buscar mis números");
    fireEvent.click(await screen.findByRole("button", { name: "Conectar este número" }));
    await waitFor(() => expect(screen.getByText("https://c.example/wa")).toBeTruthy());
    expect(screen.getByText("cvwh_1")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Falta un paso para recibir");
  });
});

describe("fallaDeAlta", () => {
  const api = (status: number, cuerpo: unknown) => new ErrorApi(status, cuerpo, "/x");
  it("traduce el código y dice dónde se arregla; nunca muestra texto de afuera", () => {
    expect(fallaDeAlta(api(422, { codigo: "PIN_REQUERIDO" }))).toMatchObject({ pide: "pin" });
    expect(fallaDeAlta(api(422, { codigo: "TOKEN_SIN_PERMISOS", faltan: ["whatsapp_business_messaging", "<b>"] })).error).toContain("falta el permiso whatsapp_business_messaging.");
    expect(fallaDeAlta(api(422, { codigo: "toString", message: "texto crudo" })).error).not.toContain("crudo");
    expect(fallaDeAlta(api(422, { codigo: "NUMERO_NO_DISPONIBLE", estado: "BANNED" })).error).toContain("bloqueó");
    expect(fallaDeAlta(api(422, { codigo: "NUMERO_NO_DISPONIBLE", estado: "PENDING" })).error).toContain("Esperá");
    expect(fallaDeAlta(new Error("x")).error).toContain("No pudimos hablar con Meta");
  });
});
