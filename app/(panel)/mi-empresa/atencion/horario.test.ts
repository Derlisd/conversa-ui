import { describe, expect, it } from "vitest";
import { armarHorario } from "./horario";

const f = (pares: [string, string][]) => {
  const d = new FormData();
  for (const [k, v] of pares) d.append(k, v);
  return d;
};
const cerrarTodoMenos = (dia: string) => (["lun", "mar", "mie", "jue", "vie", "sab", "dom"].filter((x) => x !== dia).map((x) => [`${x}_cerrado`, "on"]) as [string, string][]);

describe("armarHorario", () => {
  it("heredar manda {}", () => expect(armarHorario(f([["hereda", "on"]]))).toEqual({ horario: {} }));
  it("un día abierto con su tramo", () => {
    expect(armarHorario(f([...cerrarTodoMenos("lun"), ["lun_desde", "08:00"], ["lun_hasta", "12:00"]]))).toEqual({ horario: { lun: [{ desde: "08:00", hasta: "12:00" }] } });
  });
  it("tramo al revés o todo cerrado se rechaza", () => {
    expect("error" in armarHorario(f([...cerrarTodoMenos("lun"), ["lun_desde", "12:00"], ["lun_hasta", "08:00"]]))).toBe(true);
    expect("error" in armarHorario(f(cerrarTodoMenos("zzz")))).toBe(true);
  });
});
