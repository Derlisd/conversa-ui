import { describe, expect, it } from "vitest";
import { armarCondiciones, campoDelError, decimalDeEntrada } from "./condiciones-cuerpo";

const form = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};
const base = { origen: "MANUAL", control: "LIBRO", si_clave_falla: "DERIVAR", techo_inferencia_usd: "" };

describe("armarCondiciones", () => {
  it("con origen ERP no manda nada del plan (la API lo rechazaría)", () => {
    const r = armarCondiciones(form({ ...base, origen: "ERP", cupo_respuestas: "100", precio_extra: "1", moneda_extra: "USD" }));
    expect(r).toEqual({ cuerpo: { origen: "ERP", control: "LIBRO", si_clave_falla: "DERIVAR", techo_inferencia_usd: null } });
  });
  it("con origen manual manda el plan, con vacíos como null y el precio con su moneda", () => {
    const r = armarCondiciones(form({ ...base, cupo_respuestas: "1000", precio_extra: "0,10", moneda_extra: "usd", permite_extra: "on", tope_extra_holding: "", funciones: ["BOT", "COPILOTO"], techo_inferencia_usd: "12,5" }));
    expect(r).toEqual({
      cuerpo: {
        origen: "MANUAL", control: "LIBRO", si_clave_falla: "DERIVAR", techo_inferencia_usd: "12.5", cupo_respuestas: 1000, precio_extra: "0.10", moneda_extra: "USD",
        permite_extra: true, tope_extra_holding: null, funciones: ["BOT", "COPILOTO"],
      },
    });
  });
  it("el precio sin moneda (o al revés) se rechaza junto al campo que falta", () => {
    expect(armarCondiciones(form({ ...base, precio_extra: "1" }))).toMatchObject({ campo: "moneda_extra" });
    expect(armarCondiciones(form({ ...base, moneda_extra: "PYG" }))).toMatchObject({ campo: "precio_extra" });
  });
  it("cada valor inválido apunta a su campo", () => {
    expect(armarCondiciones(form({ ...base, cupo_respuestas: "-1" }))).toMatchObject({ campo: "cupo_respuestas" });
    expect(armarCondiciones(form({ ...base, tope_extra_holding: "1,5" }))).toMatchObject({ campo: "tope_extra_holding" });
    expect(armarCondiciones(form({ ...base, precio_extra: "0", moneda_extra: "USD" }))).toMatchObject({ campo: "precio_extra" });
    expect(armarCondiciones(form({ ...base, precio_extra: "1", moneda_extra: "US" }))).toMatchObject({ campo: "moneda_extra" });
    expect(armarCondiciones(form({ ...base, techo_inferencia_usd: "abc" }))).toMatchObject({ campo: "techo_inferencia_usd" });
    expect(armarCondiciones(form({ ...base, control: "otro" }))).toMatchObject({ campo: "control" });
    expect(armarCondiciones(form({ ...base, origen: "" }))).toMatchObject({ campo: "origen" });
  });
  it("ignora funciones que no existen", () => {
    const r = armarCondiciones(form({ ...base, funciones: ["BOT", "HACK", "BOT"] }));
    expect(r).toMatchObject({ cuerpo: { funciones: ["BOT"] } });
  });
});

describe("campoDelError", () => {
  it("ubica los mensajes de la API en su campo", () => {
    expect(campoDelError("cupo_respuestas debe ser un número entero")).toBe("cupo_respuestas");
    expect(campoDelError("Con origen ERP las condiciones las informa Novasis: pasá a MANUAL para cargar cupo_respuestas.")).toBe("origen");
    expect(campoDelError("El precio de la respuesta extra va con su moneda (o los dos vacíos).")).toBe("precio_extra");
    expect(campoDelError("La empresa tiene una clave propia de IA guardada: con clave propia el control tiene que ser el libro.")).toBe("control");
    expect(campoDelError("El libro de costos está apagado en este servidor: la empresa no puede pasar a controlarse por el libro.")).toBe("control");
    expect(campoDelError("El techo interno va en dólares, de 0 a 999999.9999")).toBe("techo_inferencia_usd");
    expect(campoDelError("Algo que no reconocemos")).toBeUndefined();
  });
});

describe("decimalDeEntrada", () => {
  it("acepta coma decimal y miles con punto", () => {
    expect(decimalDeEntrada("1.250,50")).toBe("1250.50");
    expect(decimalDeEntrada("0,05")).toBe("0.05");
    expect(decimalDeEntrada("0.05")).toBe("0.05");
  });
});
