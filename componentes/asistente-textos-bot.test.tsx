// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BotDelPanel, PlantillaDelBot } from "@/lib/panel";
import { armarInformacion, datosConocidos, horarioEnPalabras } from "@/lib/textos-bot";
import { FormularioBot } from "./formulario-bot";

const h = (nombre: string, disponible = true) => ({ nombre, etiqueta: nombre, descripcion: "Algo.", requiere: [], disponible });
const BOT = { activo: true, rubro: "OTRO", instrucciones: "Lo de antes", informacion: "Texto libre\nDirección: Calle 1\nPrecios: …", horario: { lun: [{ desde: "08:00", hasta: "17:00" }], mar: [{ desde: "08:00", hasta: "17:00" }] }, erp_vinculado: true, herramientas: ["vieja"], herramientas_disponibles: [h("vieja"), h("vender"), h("sin_erp", false)] } as unknown as BotDelPanel;
const PLANTILLA: PlantillaDelBot = {
  nombre: "Otro", instrucciones: "", informacion: "", herramientas: [], base: "BASE",
  funciones: [
    { clave: "informar", nombre: "Responder preguntas", descripcion: "d", instrucciones: "INFORMAR", herramientas: [], sugerida: true },
    { clave: "vender", nombre: "Tomar pedidos", descripcion: "d", instrucciones: "VENDER", herramientas: ["vender", "sin_erp"], sugerida: false },
  ],
  datos: [
    { clave: "direccion", etiqueta: "Dirección", ejemplo: "x", funciones: [] },
    { clave: "horario", etiqueta: "Horario de atención", ejemplo: "x", funciones: [], fuente: "horario" },
    { clave: "precios", etiqueta: "Precios", ejemplo: "x", funciones: [] },
    { clave: "envios", etiqueta: "Envíos", ejemplo: "x", funciones: ["vender"], fuente: "entregas" },
  ],
};
const campo = (n: string) => document.querySelector<HTMLTextAreaElement>(`textarea[name="${n}"]`)!;
const prendidas = () => [...document.querySelectorAll<HTMLInputElement>('input[name="herramienta"]')].map((i) => i.value);

describe("escribir los textos del bot", () => {
  it("completa lo conocido, arma los textos según lo elegido, y se puede deshacer", () => {
    render(<FormularioBot bot={BOT} plantillas={{ OTRO: PLANTILLA }} pagos={null} entregas={["Retiro en el local"]} avisoSinErp={null} guardar={vi.fn().mockResolvedValue({})} />);
    fireEvent.click(screen.getByRole("button", { name: "Escribir los textos por mí" }));
    expect(screen.getByLabelText("Dirección")).toHaveValue("Calle 1");
    expect(screen.getByLabelText("Horario de atención")).toHaveValue("Lunes a martes de 08:00 a 17:00");
    expect(screen.getByLabelText("Precios")).toHaveValue("");
    expect(screen.queryByLabelText("Envíos")).toBeNull();
    fireEvent.click(screen.getByLabelText(/Tomar pedidos/));
    expect(screen.getByLabelText("Envíos")).toHaveValue("Retiro en el local");
    expect(screen.getByText("Sin completar: Precios.")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("De usted"));
    fireEvent.click(screen.getByRole("button", { name: "Escribir los textos" }));
    expect(campo("instrucciones").value).toBe("Tratá siempre al cliente de usted.\nBASE\nINFORMAR\nVENDER");
    expect(campo("informacion").value).toBe("Texto libre\nDirección: Calle 1\nHorario de atención: Lunes a martes de 08:00 a 17:00\nEnvíos: Retiro en el local");
    expect(prendidas()).toEqual(["vender"]);
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(campo("instrucciones").value).toBe("Lo de antes");
    expect(campo("informacion").value).toBe(BOT.informacion);
    expect(prendidas()).toEqual(["vieja"]);
  });

  it("actualiza el renglón que ya está en vez de repetirlo", () => {
    const una = armarInformacion("Hola", PLANTILLA.datos, { direccion: "A" });
    expect(armarInformacion(una, PLANTILLA.datos, { direccion: "B" })).toBe("Hola\nDirección: B");
    expect(datosConocidos(PLANTILLA.datos, una, {}).direccion).toBe("A");
  });

  it("horario en palabras: junta días iguales seguidos; sin días, vacío", () => {
    const r = [{ desde: "08:00", hasta: "12:00" }];
    expect(horarioEnPalabras({ lun: r, mie: r, jue: [...r, { desde: "14:00", hasta: "18:00" }] })).toBe("Lunes de 08:00 a 12:00; miércoles de 08:00 a 12:00; jueves de 08:00 a 12:00 y de 14:00 a 18:00");
    expect(horarioEnPalabras({})).toBe("");
  });
});
