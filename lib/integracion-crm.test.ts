import { describe, expect, it } from "vitest";
import { TEXTO_SIN_RESPUESTA, armarCuerpoIntegracionCrm, avisoCapacidades, avisosFaltantes } from "./integracion-crm";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const BASE: [string, string][] = [["validador", "OBSERVAR"], ["inactividad_horas", "12"], ["retencion_resumen_meses", "24"], ["retencion_transcripcion_meses", "12"], ["aviso_privacidad", ""]];

describe("armarCuerpoIntegracionCrm", () => {
  it("las casillas ausentes viajan false y las marcadas true", () => {
    const r = armarCuerpoIntegracionCrm(form([...BASE, ["resumenes", "on"], ["copiloto", "on"]]));
    expect(r).toEqual({ cuerpo: { resumenes: true, captura_leads: false, copiloto: true, transcripcion: false, validador: "OBSERVAR", inactividad_horas: 12, retencion_resumen_meses: 24, retencion_transcripcion_meses: 12, aviso_privacidad: "" } });
  });
  it.each([
    ["inactividad_horas", "1"],
    ["inactividad_horas", "73"],
    ["inactividad_horas", "abc"],
    ["retencion_resumen_meses", "5"],
    ["retencion_transcripcion_meses", "0"],
    ["retencion_transcripcion_meses", "61"],
  ])("rechaza %s=%s", (campo, valor) => {
    const r = armarCuerpoIntegracionCrm(form([...BASE.filter(([k]) => k !== campo), [campo, valor]]));
    expect(r).toHaveProperty("error");
  });
  it("rechaza un aviso de más de 500 caracteres y un validador desconocido", () => {
    expect(armarCuerpoIntegracionCrm(form([...BASE.filter(([k]) => k !== "aviso_privacidad"), ["aviso_privacidad", "x".repeat(501)]]))).toHaveProperty("error");
    expect(armarCuerpoIntegracionCrm(form([...BASE.filter(([k]) => k !== "validador"), ["validador", "ROOT"]]))).toHaveProperty("error");
  });
});

describe("avisoCapacidades", () => {
  const vinculado = { erp: { vinculado: true, invalida: false } };
  it("sólo avisa «sin permiso de CRM» cuando el motivo es SIN_SCOPE", () => {
    expect(avisoCapacidades({ ...vinculado, capacidades: {}, capacidades_motivo: "SIN_SCOPE" })).toBe("La clave del ERP no tiene permiso de CRM");
  });
  it("si el ERP no responde dice «Novasis no responde», no «sin permiso»", () => {
    expect(avisoCapacidades({ ...vinculado, capacidades: null, capacidades_motivo: "SIN_RESPUESTA" })).toBe(TEXTO_SIN_RESPUESTA);
    expect(avisoCapacidades({ ...vinculado, capacidades: null })).toBe(TEXTO_SIN_RESPUESTA);
  });
  it("capacidades vigentes (motivo null): sin aviso", () => {
    expect(avisoCapacidades({ ...vinculado, capacidades: { crm: true }, capacidades_motivo: null })).toBeNull();
  });
  it("sin ERP vinculado o con clave inválida: sin aviso", () => {
    expect(avisoCapacidades({ erp: { vinculado: false, invalida: false }, capacidades: null, capacidades_motivo: "SIN_SCOPE" })).toBeNull();
    expect(avisoCapacidades({ erp: { vinculado: true, invalida: true }, capacidades: null })).toBeNull();
  });
});

describe("avisosFaltantes", () => {
  it("un aviso por pieza; tolera lo que no es lista", () => {
    expect(avisosFaltantes(["PUBLIC_BASE_URL", " COPILOTO_URL "])).toEqual(["Apagado: falta configurar PUBLIC_BASE_URL", "Apagado: falta configurar COPILOTO_URL"]);
    expect(avisosFaltantes(undefined)).toEqual([]);
    expect(avisosFaltantes([1, "", null])).toEqual([]);
  });
});
