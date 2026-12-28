import { describe, expect, it } from "vitest";
import { alcanceEnPalabras, textoDeFalta } from "./borrado";

describe("lo que falta terminar de borrar", () => {
  it("se dice en palabras", () => {
    expect(textoDeFalta({ falta: ["archivos", "chatwoot", "novasis"], chatwoot_apagado: false })).toBe(
      "Falta borrar los archivos (fotos, audios y documentos), la copia en Chatwoot y la copia en Novasis. Se reintenta solo.",
    );
    expect(textoDeFalta({ falta: ["archivos", "repaso"], chatwoot_apagado: false })).toBe("Falta borrar los archivos (fotos, audios y documentos). Se reintenta solo.");
    expect(textoDeFalta({ falta: ["repaso"], chatwoot_apagado: false })).toBe("Falta una última revisión: se hace sola en unos minutos.");
    expect(textoDeFalta({ falta: [], chatwoot_apagado: false })).toBeNull();
  });
  it("con Chatwoot apagado no promete que sale solo", () => {
    expect(textoDeFalta({ falta: ["chatwoot"], chatwoot_apagado: true })).toBe(
      "Falta borrar la copia en Chatwoot. La conexión con Chatwoot está apagada: avisale a Novasis para que la prenda.",
    );
  });
});

describe("cuánto se borra", () => {
  it("cuenta conversaciones, mensajes y archivos, en singular y plural", () => {
    expect(alcanceEnPalabras({ conversaciones: 1, mensajes: 14, archivos: 0 })).toBe("1 conversación, 14 mensajes y 0 archivos");
    expect(alcanceEnPalabras({ conversaciones: 2, mensajes: 1, archivos: 1 })).toBe("2 conversaciones, 1 mensaje y 1 archivo");
  });
});
