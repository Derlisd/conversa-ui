import { describe, expect, it } from "vitest";
import { cuantosMensajes, enlaceQueNoEntra } from "./partir";

/** Los mismos casos que `conversaciones/partir-texto.spec.ts` de la API: si uno cambia allá, cambia acá. */
describe("en cuántos mensajes sale un texto", () => {
  it.each([
    ["justo en el tope", "a".repeat(1000), 1],
    ["un byte más", "a".repeat(1001), 2],
    ["las tildes pesan dos", "á".repeat(501), 2],
    ["emojis compuestos, 25 bytes cada uno", "👨‍👩‍👧‍👦".repeat(41), 2],
    ["solo espacios", " ".repeat(1500), 1],
    ["un enlace que entra pasa entero al segundo", `${"a".repeat(600)} https://t.co/${"b".repeat(500)}`, 2],
    ["un enlace que no entra no se parte", `hola https://t.co/${"b".repeat(1100)} ${"a".repeat(900)}`, 1],
  ])("%s", (_, texto, cuantos) => expect(cuantosMensajes(texto, 1000)).toBe(cuantos));

  it("reconoce el enlace que no entra, y sin tope no hay ninguno", () => {
    const largo = `www.tienda.com/${"b".repeat(1100)}`;
    expect([enlaceQueNoEntra(largo, 1000), enlaceQueNoEntra(largo, null), enlaceQueNoEntra("b".repeat(1100), 1000)]).toEqual([true, false, false]);
  });
});
