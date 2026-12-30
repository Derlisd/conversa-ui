// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CanalDeLaEmpresa } from "@/lib/alcance";
import type { BotDelPanel } from "@/lib/panel";
import { FormularioBot } from "./formulario-bot";

const herramienta = (nombre: string, etiqueta: string, disponible = true) => ({ nombre, etiqueta, descripcion: "Algo.", requiere: [], disponible });
const BOT: BotDelPanel = {
  activo: true,
  rubro: "OTRO",
  instrucciones: "",
  informacion: "",
  horario: {},
  erp_vinculado: true,
  herramientas: ["verificar_identidad", "mostrar_productos"],
  herramientas_disponibles: [herramienta("verificar_identidad", "Verificar identidad"), herramienta("mostrar_productos", "Mostrar productos con imagen")],
  max_fotos: 3,
  datos_cliente: { cedula: false, factura: "si_pide", ubicacion: "obligatoria" },
  habilidades: { cuotas: { activa: true, libertad: "INFORMA" }, condiciones_comerciales: { activa: true, libertad: "INFORMA" }, oportunidades: { activa: true, libertad: "HACE" } },
  habilidades_disponibles: [
    { clave: "condiciones_comerciales", nombre: "Condiciones comerciales", libertades: ["INFORMA", "HACE"], falta: null },
    { clave: "cuotas", nombre: "Cuotas", libertades: ["INFORMA", "PROPONE"], falta: null },
    { clave: "oportunidades", nombre: "Oportunidades", libertades: ["HACE"], falta: null },
  ],
};
const WA: CanalDeLaEmpresa[] = [{ tipo: "WHATSAPP", proveedor: "META_CLOUD" }];
const IG: CanalDeLaEmpresa[] = [{ tipo: "INSTAGRAM", proveedor: "META_INSTAGRAM" }];
const OTRO: CanalDeLaEmpresa[] = [{ tipo: "WHATSAPP", proveedor: "EVOLUTION_CLOUD" }];

const montar = (bot: Partial<BotDelPanel> = {}, canales: CanalDeLaEmpresa[] | null = WA, capturaLeads: boolean | null = true) =>
  render(<FormularioBot bot={{ ...BOT, ...bot }} plantillas={{}} pagos={null} avisoSinErp={null} guardar={vi.fn().mockResolvedValue({})} canales={canales} capturaLeads={capturaLeads} />);

describe("FormularioBot: ayudas y avisos de lo que hoy no rige", () => {
  it("dice dónde responde, de quién es el horario y para qué sirve el rubro", () => {
    montar();
    expect(screen.getByText(/WhatsApp \(API de Meta\), Instagram y Messenger\. En los demás canales no/)).toBeInTheDocument();
    expect(screen.getByText(/El bot responde siempre/)).toBeInTheDocument();
    expect(screen.getByText(/El rubro no cambia cómo responde el bot/)).toBeInTheDocument();
  });

  it("con todo en regla no hay ningún aviso", () => {
    montar();
    expect(screen.queryByText(/^Hoy /)).toBeNull();
  });

  it("sin canal del bot avisa en «Bot activo»; apagado o sin el dato, no", () => {
    const aviso = /Hoy no responde/;
    const a = montar({}, OTRO);
    expect(screen.getByText(aviso)).toBeInTheDocument();
    a.unmount();
    const b = montar({ activo: false }, OTRO);
    expect(screen.queryByText(aviso)).toBeNull();
    b.unmount();
    montar({}, null);
    expect(screen.queryByText(aviso)).toBeNull();
  });

  it("solo Instagram: avisa identidad, cuotas y ubicación; con WhatsApp además, no", () => {
    const a = montar({}, IG);
    expect(screen.getAllByText(/Hoy no tiene efecto: el bot solo atiende por Instagram/)).toHaveLength(2);
    expect(screen.getByText(/Hoy no frena ningún pedido/)).toBeInTheDocument();
    a.unmount();
    montar({}, [...IG, ...WA]);
    expect(screen.queryByText(/solo atiende por Instagram/)).toBeNull();
  });

  it("oportunidades avisa sin «Captura de leads»; con ella no", () => {
    const a = montar({}, WA, false);
    expect(screen.getByText(/Hoy no mueve nada/)).toBeInTheDocument();
    a.unmount();
    montar();
    expect(screen.queryByText(/Hoy no mueve nada/)).toBeNull();
  });

  it("fotos: avisa sin «Mostrar productos con imagen»; con 0 fotos o con ella, no", () => {
    const aviso = /Hoy no manda fotos/;
    const a = montar({ herramientas: [] });
    expect(screen.getByText(aviso)).toBeInTheDocument();
    a.unmount();
    const b = montar({ herramientas: [], max_fotos: 0 });
    expect(screen.queryByText(aviso)).toBeNull();
    b.unmount();
    montar();
    expect(screen.queryByText(aviso)).toBeNull();
  });
});
