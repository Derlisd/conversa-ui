import { expect, it } from "vitest";
import { notaLegible } from "./nota-derivacion";

it("de la nota del bot queda lo que escribió, sin el motivo repetido ni los nombres internos", () => {
  expect(notaLegible("Derivada por el bot: el cliente pidió hablar con una persona.\nResumen: Quiere cambiar el talle.\nConsultas del bot: derivar_a_humano (ok), buscar_productos (error)")).toBe("Resumen: Quiere cambiar el talle.");
  expect(notaLegible("Derivada por el bot: el cliente pidió hablar con una persona.\nConsultas del bot: derivar_a_humano (ok)")).toBeNull();
});
it("lo que escribió una persona no se toca", () => {
  expect(notaLegible(" Ojo con el precio\nConsultas del bot: raro ")).toBe("Ojo con el precio\nConsultas del bot: raro");
  expect(notaLegible(null)).toBeNull();
  expect(notaLegible("  ")).toBeNull();
});
