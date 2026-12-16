import { describe, expect, it } from "vitest";
import { leerConsulta } from "./listado";
import { CONFIG_SEGUIMIENTOS, RESULTADOS, leerHoras, nombreDeMotivo, nombreDeResultado, NOMBRE_RESULTADOS, textoDeHoras } from "./seguimiento";

describe("leerHoras", () => {
  it.each([["3, 22", [3, 22]], ["3", [3]], ["1,24,47", [1, 24, 47]], ["3 22", [3, 22]]])("%s", (t, esperado) => expect(leerHoras(t)).toEqual(esperado));
  it.each(["", "0", "48", "3, 3", "22, 3", "1,2,3,4", "3,x", "3.5", "-1"])("rechaza «%s»", (t) => expect(leerHoras(t)).toBeNull());
  it("ida y vuelta", () => expect(textoDeHoras([3, 22])).toBe("3, 22"));
});

describe("nombres que se ven", () => {
  it("cada resultado tiene un texto propio, sin la clave cruda", () => {
    for (const r of RESULTADOS) {
      expect(NOMBRE_RESULTADOS[r]).toBeTruthy();
      expect(nombreDeResultado(r)).not.toBe(r);
    }
  });
  it("lo que esta versión no conoce no muestra la clave", () => {
    expect(nombreDeMotivo("MOTIVO_NUEVO")).toBe("Otro");
    expect(nombreDeMotivo("DESCUENTO_SIN_USAR")).toBe("Descuento sin usar");
    expect(nombreDeResultado("NUEVO_RESULTADO")).toBe("Terminado");
  });
});

describe("la consulta de la URL (los filtros sobreviven al refresco)", () => {
  it("lee estado, motivo, resultado, búsqueda, orden y página; ignora lo inválido", () => {
    const c = leerConsulta({ q: " Ana ", estado: "ACTIVO", motivo: "CARRITO", resultado: "BAJA", orden: "proximo_en", dir: "asc", pagina: "3" }, CONFIG_SEGUIMIENTOS);
    expect(c).toMatchObject({ q: "Ana", pagina: 3, orden: "proximo_en", dir: "asc", filtros: { estado: "ACTIVO", motivo: "CARRITO", resultado: "BAJA" } });
    const mala = leerConsulta({ estado: "X", resultado: "Y", orden: "telefono" }, CONFIG_SEGUIMIENTOS);
    expect(mala.filtros).toEqual({});
    expect(mala.orden).toBe("creado_en");
  });
});
