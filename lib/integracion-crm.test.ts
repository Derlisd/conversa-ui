import { describe, expect, it } from "vitest";
import { MOTIVOS_CAPACIDADES_API } from "./capacidades-motivo.fixture";
import { armarCuerpoIntegracionCrm, avisoCapacidades, type MotivoCapacidades } from "./integracion-crm";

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
  it.each(Object.entries(MOTIVOS_CAPACIDADES_API))("%s muestra su mensaje", (motivo, texto) => {
    expect(avisoCapacidades({ capacidades_motivo: motivo as MotivoCapacidades })).toBe(texto);
  });
  it("sin motivo (todo bien) no avisa", () => {
    expect(avisoCapacidades({ capacidades_motivo: null })).toBeNull();
    expect(avisoCapacidades({})).toBeNull();
  });
});
