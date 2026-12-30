// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MOTIVOS_CAPACIDADES_API } from "@/lib/capacidades-motivo.fixture";
import type { IntegracionCrm, MotivoCapacidades } from "@/lib/integracion-crm";
import { FormularioIntegracionCrm, type EmpresaDelCrm } from "./formulario-integracion-crm";

const datos: IntegracionCrm = {
  resumenes: true,
  inactividad_horas: 12,
  captura_leads: true,
  copiloto: true,
  transcripcion: true,
  validador: "OBSERVAR",
  retencion_resumen_meses: 24,
  retencion_transcripcion_meses: 12,
  aviso_privacidad: "",
  capacidades: { conecta: true },
  copiloto_estado: "pendiente",
  uso_ia: { total_usd: 1.5, por_tipo: { BOT: 1, RESUMEN: 0.5, TRANSCRIPCION: 0 }, techo_usd: 20, desde: "2026-12-01" },
  erp: { vinculado: true, invalida: false },
};

const montar = (parcial: Partial<IntegracionCrm> = {}, soloLectura = false, guardar = vi.fn().mockResolvedValue({})) =>
  render(<FormularioIntegracionCrm datos={{ ...datos, ...parcial }} guardar={guardar} soloLectura={soloLectura} />);

describe("FormularioIntegracionCrm", () => {
  it("dice en qué canales funciona cada pieza", () => {
    montar();
    expect(screen.queryByText(/Instagram y Messenger todavía no/)).toBeNull();
    expect(screen.getByText(/solo llegan los de WhatsApp/)).toBeInTheDocument();
    expect(screen.getByText(/notas de voz de cualquier canal/)).toBeInTheDocument();
    expect(screen.getByText(/también si es una derivación/)).toBeInTheDocument();
  });

  it("valida rangos antes de enviar", () => {
    const guardar = vi.fn().mockResolvedValue({});
    montar({}, false, guardar);
    fireEvent.change(screen.getByRole("spinbutton", { name: /Horas de inactividad/ }), { target: { value: "100" } });
    fireEvent.submit(screen.getByRole("button", { name: "Guardar cambios" }).closest("form")!);
    expect(screen.getByText("Las horas de inactividad deben ser un número entero entre 2 y 72.")).toBeInTheDocument();
    expect(guardar).not.toHaveBeenCalled();
  });

  it("muestra IA del mes por tipo", () => {
    montar();
    expect(screen.getByText(/IA del mes: 1,50 de 20,00 USD/)).toBeInTheDocument();
    expect(screen.getByText("Resúmenes", { selector: "dt" })).toBeInTheDocument();
    expect(screen.getByText("Copiloto: pendiente de instalar")).toBeInTheDocument();
  });

  it("sin uso_ia (panel de la empresa) el formulario se dibuja sin la tarjeta «IA del mes» ni dólares", () => {
    const sinUso: IntegracionCrm = { ...datos };
    delete sinUso.uso_ia;
    const { container } = render(<FormularioIntegracionCrm datos={sinUso} guardar={vi.fn().mockResolvedValue({})} />);
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeInTheDocument();
    expect(screen.queryByText(/IA del mes/)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/USD/);
  });

  it("AGENTE ve el formulario deshabilitado", () => {
    montar({}, true);
    expect(screen.getByRole("switch", { name: "Resúmenes" })).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: /Horas de inactividad/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).not.toBeInTheDocument();
    expect(screen.getByText(/Solo un administrador puede cambiar/)).toBeInTheDocument();
  });

  it.each(Object.entries(MOTIVOS_CAPACIDADES_API))("capacidades_motivo %s muestra su mensaje", (motivo, texto) => {
    montar({ capacidades: null, capacidades_motivo: motivo as MotivoCapacidades });
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it("muestra «Apagado: falta configurar X» por cada pieza que falta", () => {
    montar({ faltantes: ["PUBLIC_BASE_URL", "COPILOTO_URL"] });
    expect(screen.getByText("Apagado: falta configurar PUBLIC_BASE_URL")).toBeInTheDocument();
    expect(screen.getByText("Apagado: falta configurar COPILOTO_URL")).toBeInTheDocument();
  });

  it("a la pieza que manda la API a la empresa también le antepone «Apagado: falta configurar»", () => {
    montar({ faltantes: ["Resúmenes", "Fotos y archivos"] });
    expect(screen.getByText("Apagado: falta configurar Resúmenes")).toBeInTheDocument();
    expect(screen.getByText("Apagado: falta configurar Fotos y archivos")).toBeInTheDocument();
  });

  it("con todo apagado invita a activar la integración de la empresa", () => {
    montar({ resumenes: false, captura_leads: false, copiloto: false, transcripcion: false });
    expect(screen.getByText("Activá la integración para esta empresa")).toBeInTheDocument();
  });
});

const WA = [{ tipo: "WHATSAPP", proveedor: "META_CLOUD" }];
const IG = [{ tipo: "INSTAGRAM", proveedor: "META_INSTAGRAM" }];
const conEmpresa = (empresa: Partial<EmpresaDelCrm> = {}, parcial: Partial<IntegracionCrm> = {}) =>
  render(<FormularioIntegracionCrm datos={{ ...datos, ...parcial }} guardar={vi.fn().mockResolvedValue({})} empresa={{ modo: "CHATWOOT", canales: WA, bot: { activo: true, habilidades: {} }, ...empresa }} />);

describe("FormularioIntegracionCrm: avisos de lo que hoy no rige", () => {
  it.each([/ningún resumen llega a Novasis/, /no registra a nadie/])("sin WhatsApp avisa %s; con WhatsApp no", (aviso) => {
    const { unmount } = conEmpresa({ canales: IG });
    expect(screen.getByText(aviso)).toBeInTheDocument();
    unmount();
    conEmpresa();
    expect(screen.queryByText(aviso)).toBeNull();
  });

  it("copiloto: avisa con la bandeja propia y enlaza sus ajustes; con Chatwoot o apagado no", () => {
    const aviso = /Hoy no tiene efecto: atendés en la bandeja/;
    const a = conEmpresa({ modo: "CONECTA" });
    expect(screen.getByText(aviso)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Ajustes de la bandeja" })[0]).toHaveAttribute("href", "/ajustes-bandeja");
    a.unmount();
    const b = conEmpresa();
    expect(screen.queryByText(aviso)).toBeNull();
    b.unmount();
    conEmpresa({ modo: "CONECTA" }, { copiloto: false });
    expect(screen.queryByText(aviso)).toBeNull();
  });

  it("validador: antes de guardar avisa qué habilidades se apagan", () => {
    const bot = { activo: true, habilidades: { condiciones_comerciales: { activa: true }, cuotas: { activa: true } } };
    const a = conEmpresa({ bot }, { validador: "APLICAR" });
    expect(screen.queryByText(/deja de usar/)).toBeNull();
    a.unmount();
    const b = conEmpresa({ bot }, { validador: "OBSERVAR" });
    expect(screen.getByText("Hoy el bot no usa «Condiciones comerciales», «Cuotas». Para que rijan, poné el validador en «Aplicar».")).toBeInTheDocument();
    b.unmount();
    conEmpresa({}, { validador: "OBSERVAR" });
    expect(screen.queryByText(/«Cuotas»/)).toBeNull();
  });

  it("validador: al bajarlo desde «Aplicar» avisa antes de guardar", async () => {
    conEmpresa({ bot: { activo: true, habilidades: { condiciones_comerciales: { activa: true } } } }, { validador: "APLICAR" });
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: "Observar" }));
    expect(screen.getByText(/Si guardás así, el bot deja de usar «Condiciones comerciales»/)).toBeInTheDocument();
  });

  it("aviso de privacidad: avisa con el bot apagado o sin canal del bot; si no, o sin texto, no", () => {
    const con = { aviso_privacidad: "Cuidamos tus datos." };
    const a = conEmpresa({ bot: { activo: false } }, con);
    expect(screen.getByText(/Hoy no sale: el bot está apagado/)).toBeInTheDocument();
    a.unmount();
    const b = conEmpresa({ canales: [{ tipo: "WHATSAPP", proveedor: "EVOLUTION_CLOUD" }] }, con);
    expect(screen.getByText(/Hoy no sale: no tenés un canal/)).toBeInTheDocument();
    b.unmount();
    const c = conEmpresa({}, con);
    expect(screen.queryByText(/Hoy no sale/)).toBeNull();
    c.unmount();
    conEmpresa({ bot: { activo: false } });
    expect(screen.queryByText(/Hoy no sale/)).toBeNull();
  });
});
