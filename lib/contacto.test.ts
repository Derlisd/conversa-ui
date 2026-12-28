import { describe, expect, it } from "vitest";
import { datosBorrados, nombreDeContacto, nombreDeConversacion, usuarioDeRed } from "./contacto";

describe("cómo se llama un contacto", () => {
  it("el nombre, y si no el teléfono o el correo", () => {
    expect(nombreDeContacto({ nombre: " Ana ", telefono: "+595" }, "WHATSAPP")).toBe("Ana");
    expect(nombreDeContacto({ nombre: null, telefono: "+595" }, "WHATSAPP")).toBe("+595");
    expect(nombreDeContacto({ nombre: null, telefono: null, correo: "a@b.co" }, "EMAIL")).toBe("a@b.co");
  });

  it("sin nada, en Instagram y Messenger dice de dónde es; en el resto, «Sin nombre»", () => {
    expect(nombreDeContacto({ nombre: "  ", telefono: null }, "INSTAGRAM")).toBe("Cliente de Instagram");
    expect(nombreDeContacto({ nombre: null }, "MESSENGER")).toBe("Cliente de Messenger");
    expect(nombreDeContacto({ nombre: null, telefono: null }, "WHATSAPP")).toBe("Sin nombre");
    expect(nombreDeContacto({ nombre: null })).toBe("Sin nombre");
  });

  it("el usuario de la red lleva una sola arroba", () => {
    expect([usuarioDeRed({ usuario_red: "ana.py" }), usuarioDeRed({ usuario_red: "@ana.py" }), usuarioDeRed({ usuario_red: null }), usuarioDeRed({})]).toEqual(["@ana.py", "@ana.py", null, null]);
  });
});

describe("una persona a la que se le borraron los datos", () => {
  const vacia = { estado: "CERRADA", contacto: { nombre: null, telefono: null, usuario_red: null }, ultimo_mensaje: { borrado: true } };

  it("se reconoce por quedar sin identidad, cerrada y con lo último borrado", () => {
    expect(datosBorrados(vacia)).toBe(true);
    expect(datosBorrados({ ...vacia, contacto: { nombre: null, telefono_e164: null } })).toBe(true);
  });
  it.each([
    ["con nombre", { contacto: { nombre: "Ana" } }],
    ["con teléfono", { contacto: { nombre: null, telefono: "+595" } }],
    ["con usuario", { contacto: { nombre: null, usuario_red: "ana" } }],
    ["abierta", { estado: "HUMANO" }],
    ["sin lo último borrado", { ultimo_mensaje: { borrado: false } }],
    ["sin mensajes", { ultimo_mensaje: null }],
  ])("no lo es %s", (_, cambio) => {
    expect(datosBorrados({ ...vacia, ...cambio })).toBe(false);
  });
  it("si la API dice si está borrado, manda eso en los dos sentidos", () => {
    expect(datosBorrados({ ...vacia, contacto: { ...vacia.contacto, borrado: false } })).toBe(false);
    expect(datosBorrados({ estado: "HUMANO", contacto: { nombre: "Ana", borrado: true }, ultimo_mensaje: null })).toBe(true);
    expect(nombreDeConversacion({ estado: "HUMANO", contacto: { nombre: "Ana", borrado: true }, ultimo_mensaje: null })).toBe("Datos borrados");
  });
  it("se llama «Datos borrados», y la clave interna no aparece nunca", () => {
    expect(nombreDeConversacion({ ...vacia, canal: { tipo: "INSTAGRAM" } })).toBe("Datos borrados");
    expect(nombreDeContacto({ nombre: null, telefono: "borrado:11111111-1111-4111-8111-111111111111" })).toBe("Datos borrados");
  });
});
