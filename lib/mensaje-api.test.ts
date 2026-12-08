import { describe, expect, it } from "vitest";
import { ErrorApi } from "./api";
import { mensajeDeApi, mensajeDelCuerpo } from "./mensaje-api";

const error = (status: number, cuerpo: unknown) => new ErrorApi(status, cuerpo, "/x");

describe("mensajeDeApi", () => {
  it("un 409 muestra el mensaje de la API (último administrador)", () => {
    expect(mensajeDeApi(error(409, { message: "La empresa tiene que tener al menos un administrador" }), "No se pudo")).toBe(
      "La empresa tiene que tener al menos un administrador",
    );
  });
  it("une los mensajes de validación de un 400", () => {
    expect(mensajeDeApi(error(400, { message: ["El rol no es válido.", "Falta el email."] }), "No se pudo")).toBe("El rol no es válido. Falta el email.");
  });
  it("un 500 nunca muestra el cuerpo", () => {
    expect(mensajeDeApi(error(500, { message: "select * from usuarios falló" }), "No se pudo")).toBe("No se pudo");
  });
  it("un 404 usa el texto propio del status", () => {
    expect(mensajeDeApi(error(404, { message: "Not Found" }), "No se pudo", { 404: "Esa persona ya no está." })).toBe("Esa persona ya no está.");
  });
  it("sin mensaje utilizable (largo, no texto, sin cuerpo) cae al alternativo", () => {
    expect(mensajeDeApi(error(409, null), "Alt")).toBe("Alt");
    expect(mensajeDeApi(error(409, { message: "x".repeat(500) }), "Alt")).toBe("Alt");
    expect(mensajeDeApi(error(409, { message: { a: 1 } }), "Alt")).toBe("Alt");
  });
  it("un 429 explica el throttle y un error ajeno cae al alternativo", () => {
    expect(mensajeDeApi(error(429, null), "Alt")).toContain("demasiados pedidos");
    expect(mensajeDeApi(new Error("boom"), "Alt")).toBe("Alt");
  });
});

describe("mensajeDelCuerpo", () => {
  it("ignora lo que no es un objeto con message", () => {
    expect(mensajeDelCuerpo("texto")).toBeNull();
    expect(mensajeDelCuerpo(null)).toBeNull();
  });
});
