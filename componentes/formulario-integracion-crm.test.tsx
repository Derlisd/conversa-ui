// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MOTIVOS_CAPACIDADES_API } from "@/lib/capacidades-motivo.fixture";
import type { IntegracionCrm, MotivoCapacidades } from "@/lib/integracion-crm";
import { FormularioIntegracionCrm } from "./formulario-integracion-crm";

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
  it("no promete que funcione en Instagram ni en Messenger", () => {
    montar();
    expect(screen.queryByText(/Funcionan igual/)).toBeNull();
    expect(screen.getByText(/En Instagram y Messenger todavía no/)).toBeInTheDocument();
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
