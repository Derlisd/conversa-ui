import { describe, expect, it } from "vitest";
import { nombreDeContacto, usuarioDeRed } from "./contacto";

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
