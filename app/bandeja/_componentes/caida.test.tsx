// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useCaida, type ParteDeLaPantalla } from "./caida";

const partes = (...estados: ParteDeLaPantalla["estado"][]) => estados.map((estado) => ({ estado, reintentar: () => undefined }));

it.each([
  ["una parte sin respuesta y las novedades cortadas", partes("bien", "caida", "bien"), true, true],
  ["una parte sin respuesta, con las novedades llegando", partes("bien", "caida", "bien"), false, false],
  ["un error propio de una parte, aunque las novedades estén cortadas", partes("bien", "fallo", "bien"), true, false],
  ["las novedades cortadas y todo lo demás bien", partes("bien", "bien", "bien"), true, false],
])("%s", (_, lista, sinNovedades, esperado) => {
  expect(renderHook(() => useCaida(lista, sinNovedades)).result.current.enCaida).toBe(esperado);
});
