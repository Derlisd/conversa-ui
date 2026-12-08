// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { IntegracionCrm } from "@/lib/integracion-crm";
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

  it("AGENTE ve el formulario deshabilitado", () => {
    montar({}, true);
    expect(screen.getByRole("switch", { name: "Resúmenes" })).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: /Horas de inactividad/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).not.toBeInTheDocument();
    expect(screen.getByText(/Solo un administrador puede cambiar/)).toBeInTheDocument();
  });

  it("avisa que la clave del ERP no tiene permiso de CRM sólo con motivo SIN_SCOPE", () => {
    montar({ capacidades: {}, capacidades_motivo: "SIN_SCOPE" });
    expect(screen.getByText("La clave del ERP no tiene permiso de CRM")).toBeInTheDocument();
  });

  it("si Novasis no responde dice eso y no culpa a la clave", () => {
    montar({ capacidades: null, capacidades_motivo: "SIN_RESPUESTA" });
    expect(screen.getByText("Novasis no responde")).toBeInTheDocument();
    expect(screen.queryByText("La clave del ERP no tiene permiso de CRM")).not.toBeInTheDocument();
  });

  it("muestra «Apagado: falta configurar X» por cada pieza que falta", () => {
    montar({ faltantes: ["PUBLIC_BASE_URL", "COPILOTO_URL"] });
    expect(screen.getByText("Apagado: falta configurar PUBLIC_BASE_URL")).toBeInTheDocument();
    expect(screen.getByText("Apagado: falta configurar COPILOTO_URL")).toBeInTheDocument();
  });

  it("con todo apagado invita a activar la integración de la empresa", () => {
    montar({ resumenes: false, captura_leads: false, copiloto: false, transcripcion: false });
    expect(screen.getByText("Activá la integración para esta empresa")).toBeInTheDocument();
  });

  it("sin ERP vinculado no dice nada del permiso", () => {
    montar({ capacidades: null, capacidades_motivo: "SIN_SCOPE", erp: { vinculado: false, invalida: false } });
    expect(screen.queryByText("La clave del ERP no tiene permiso de CRM")).not.toBeInTheDocument();
  });
});
