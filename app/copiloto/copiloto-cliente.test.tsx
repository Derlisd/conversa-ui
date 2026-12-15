// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContextoCopiloto } from "@/lib/copiloto";
import { CopilotoCliente } from "./copiloto-cliente";

const ORIGEN = "https://chat.example.com";
const CONTEXTO: ContextoCopiloto = {
  conecta: { resumenes: [{ fin: "2026-12-01T10:00:00Z", resumen: "Pidió presupuesto de pintura", intencion: "COMPRA", resultado: "PENDIENTE" }] },
  erp: {
    cliente: { id: "c1", nombre: "Ferretería Sol", ruc_enmascarado: "8000***-1", vendedor: "Luis", ultima_compra: "2026-11-20", saldo: { saldo_pendiente: 1500000, limite_credito: 5000000, moneda: "PYG" } },
    lead: null,
    pedidos: [{ codigo: "P-100", fecha: "2026-11-20", estado: "ENTREGADO", total: 250000, moneda: "PYG" }],
    oportunidades: [{ titulo: "Obra norte", etapa: "Negociación", valor: 900000 }],
    ficha_path: "/crm/clientes/c1",
  },
  aviso: null,
  saldo_visible: true,
  ficha_url: "https://erp.example.com/crm/clientes/c1",
};

type Ruta = (url: string, init?: RequestInit) => { status?: number; cuerpo?: unknown };
let ruta: Ruta;
const llamadas: { url: string; init?: RequestInit }[] = [];

beforeEach(() => {
  llamadas.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init });
      const r = ruta(url, init);
      const status = r.status ?? 200;
      return new Response(status === 204 ? null : JSON.stringify(r.cuerpo ?? {}), { status, headers: { "content-type": "application/json" } });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const appContext = (origin = ORIGEN) =>
  act(async () => {
    window.dispatchEvent(new MessageEvent("message", { origin, data: JSON.stringify({ event: "appContext", data: { conversation: { id: 77, account_id: 5 }, currentAgent: { id: 9 } } }) }));
  });
const montar = async (ctx: ContextoCopiloto | { status: number; cuerpo?: unknown } = CONTEXTO) => {
  ruta = (url) => {
    if (url.startsWith("/copiloto/api/contexto")) return "status" in ctx ? ctx : { cuerpo: ctx };
    return { status: 204 };
  };
  render(<CopilotoCliente origenChatwoot={ORIGEN} />);
  await appContext();
};

describe("CopilotoCliente", () => {
  it("muestra el contexto del cliente, saldo, pedidos, oportunidades y conversaciones anteriores", async () => {
    await montar();
    expect(await screen.findByText("Ferretería Sol")).toBeInTheDocument();
    expect(screen.getByText(/Saldo pendiente: 1\.500\.000 PYG/)).toBeInTheDocument();
    expect(screen.getByText(/P-100/)).toBeInTheDocument();
    expect(screen.getByText(/Obra norte/)).toBeInTheDocument();
    expect(screen.getByText("Pidió presupuesto de pintura")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir ficha en Novasis" })).toHaveAttribute("href", "https://erp.example.com/crm/clientes/c1");
    expect(llamadas[0].url).toBe("/copiloto/api/contexto?cuenta=5&cw_id=77&agente=9");
  });

  it("oculta saldo si saldo_visible=false", async () => {
    await montar({ ...CONTEXTO, saldo_visible: false });
    await screen.findByText("Ferretería Sol");
    expect(screen.queryByText("Saldo y crédito")).not.toBeInTheDocument();
    expect(screen.queryByText(/Saldo pendiente/)).not.toBeInTheDocument();
  });

  it("ignora un appContext de otro origen", async () => {
    ruta = () => ({ status: 204 });
    render(<CopilotoCliente origenChatwoot={ORIGEN} />);
    await appContext("https://malo.example");
    expect(llamadas).toHaveLength(0);
    expect(screen.getByText(/Esperando los datos/)).toBeInTheDocument();
  });

  it("404 muestra el texto de acceso", async () => {
    await montar({ status: 404 });
    expect(await screen.findByText("Para usar el copiloto, pedile a un administrador que te dé acceso en Novasis Conecta.")).toBeInTheDocument();
  });

  it("404 por fuera del plan: lo dice y no ofrece sugerir", async () => {
    await montar({ status: 404, cuerpo: { codigo: "COPILOTO_FUERA_DEL_PLAN" } });
    expect(await screen.findByText("El copiloto no está incluido en el plan.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sugerir respuesta" })).toBeDisabled();
  });

  it("avisa cuando el ERP no está disponible y cuando se alcanzó el tope de IA", async () => {
    await montar({ ...CONTEXTO, erp: null, aviso: "ERP_NO_DISPONIBLE" });
    expect(await screen.findByText("Datos del ERP no disponibles")).toBeInTheDocument();
  });

  describe("la sugerencia", () => {
    const sugerir = async (cuerpo: unknown = { uso_id: "11111111-1111-4111-8111-111111111111", texto: "Hola, el total es 250.000 Gs.", no_verificados: ["250.000"] }, estado = 200) => {
      await montar();
      await screen.findByText("Ferretería Sol");
      const previa = ruta;
      ruta = (url, init) => (url === "/copiloto/api/sugerencia" ? { status: estado, cuerpo } : previa(url, init));
      fireEvent.change(screen.getByRole("textbox", { name: /Indicación/ }), { target: { value: "ofrecé delivery" } });
      fireEvent.click(screen.getByRole("button", { name: "Sugerir respuesta" }));
    };

    it("marca los no verificados y NO ofrece «Insertar»", async () => {
      await sugerir();
      expect(await screen.findByDisplayValue("Hola, el total es 250.000 Gs.")).toBeInTheDocument();
      expect(screen.getByText("250.000", { selector: "mark" })).toBeInTheDocument();
      expect(screen.getByText("no verificado")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Enviar" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Insertar/ })).not.toBeInTheDocument();
      const llamada = llamadas.find((l) => l.url === "/copiloto/api/sugerencia")!;
      expect(JSON.parse(String(llamada.init?.body))).toEqual({ cuenta: 5, cw_id: 77, agente: 9, indicacion: "ofrecé delivery" });
    });

    it("Copiar copia el texto y registra la acción", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      await sugerir();
      await screen.findByDisplayValue("Hola, el total es 250.000 Gs.");
      fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith("Hola, el total es 250.000 Gs."));
      await waitFor(() => expect(llamadas.some((l) => l.url === "/copiloto/api/accion")).toBe(true));
    });

    it("Enviar pide confirmación y manda el texto editado", async () => {
      await sugerir();
      const caja = await screen.findByDisplayValue("Hola, el total es 250.000 Gs.");
      fireEvent.change(caja, { target: { value: "Hola, ya te lo preparo." } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
      expect(screen.getByText("¿Enviar este mensaje al cliente?")).toBeInTheDocument();
      expect(llamadas.some((l) => l.url === "/copiloto/api/enviar")).toBe(false);
      const previa = ruta;
      ruta = (url, init) => (url === "/copiloto/api/enviar" ? { cuerpo: { mensaje_id: "m1" } } : previa(url, init));
      fireEvent.click(screen.getByRole("button", { name: "Sí, enviar" }));
      expect(await screen.findByText("Mensaje enviado al cliente.")).toBeInTheDocument();
      const llamada = llamadas.find((l) => l.url === "/copiloto/api/enviar")!;
      expect(JSON.parse(String(llamada.init?.body))).toMatchObject({ texto: "Hola, ya te lo preparo.", uso_id: "11111111-1111-4111-8111-111111111111" });
    });

    it("el tope diario y el error del modelo tienen su texto", async () => {
      await sugerir({ codigo: "TOPE_DIARIO" }, 429);
      expect(await screen.findByText("Llegaste al máximo de sugerencias de hoy.")).toBeInTheDocument();
    });

    it("clave propia rechazada: mensaje claro, sin «Probar de nuevo» y sin volver a pedir", async () => {
      await sugerir({ codigo: "CLAVE_IA_RECHAZADA" }, 409);
      expect(await screen.findByText(/clave propia de IA/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Probar de nuevo" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sugerir respuesta" })).toBeDisabled();
    });

    it("un error del modelo ofrece «Probar de nuevo»", async () => {
      await sugerir({ codigo: null }, 502);
      expect(await screen.findByText("No pudimos generar la sugerencia.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Probar de nuevo" })).toBeInTheDocument();
    });
  });
});
