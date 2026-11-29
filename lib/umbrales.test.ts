import { describe, expect, it } from "vitest";
import { EMPRESA_INCOMPLETA_DIAS, HANDSHAKE_GRACIA_HORAS, DESCONOCIDO_HORAS, SILENCIO_ENTRANTE_HORAS, TASA_ALTA_PCT, TASA_MEDIA_PCT, TASA_PISO_MENSAJES } from "./umbrales";

/**
 * Cada umbral se fija con su NÚMERO LITERAL, no importando la constante: si alguien lo cambia, este test
 * rompe y obliga a decidirlo a propósito. (Un umbral que sólo usa la consola vive acá; los de las consultas, en la API.)
 */
describe("los umbrales que sólo usa la consola", () => {
  it("la tasa de fallos no se mira con menos de 20 mensajes", () => expect(TASA_PISO_MENSAJES).toBe(20));
  it("la tasa de fallos es 'media' desde el 25 %", () => expect(TASA_MEDIA_PCT).toBe(25));
  it("la tasa de fallos es 'alta' desde el 50 %", () => expect(TASA_ALTA_PCT).toBe(50));
  it("una empresa es 'incompleta' a los 3 días", () => expect(EMPRESA_INCOMPLETA_DIAS).toBe(3));
  it("un canal está en silencio entrante a las 24 horas", () => expect(SILENCIO_ENTRANTE_HORAS).toBe(24));
  it("un canal que no contesta alerta a la hora", () => expect(DESCONOCIDO_HORAS).toBe(1));
  it("un canal de Meta tiene 24 horas para confirmar el webhook", () => expect(HANDSHAKE_GRACIA_HORAS).toBe(24));
});
