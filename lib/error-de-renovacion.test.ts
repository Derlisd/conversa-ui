import { describe, expect, it } from "vitest";
import { ErrorApi } from "./api";
import { errorDeRenovacion, guiaDeRenovacion } from "./error-de-renovacion";

const texto = (cuerpo: unknown) => errorDeRenovacion(new ErrorApi(422, cuerpo, "/x"), "META_CLOUD");

describe("errorDeRenovacion: TOKEN_SIN_PERMISOS", () => {
  it("nombra solo el permiso que falta, sin repetir textos de afuera", () => {
    const t = texto({ codigo: "TOKEN_SIN_PERMISOS", faltan: ["whatsapp_business_messaging", "<script>"] });
    expect(t).toContain("le falta el permiso whatsapp_business_messaging.");
    expect(t).not.toContain("script");
    expect(t).not.toContain("asignada");
  });

  it("si los permisos están, manda a asignar la cuenta de WhatsApp al usuario del sistema", () => {
    expect(texto({ codigo: "TOKEN_SIN_PERMISOS" })).toContain("no tiene asignada la cuenta de WhatsApp");
  });
});

describe("guiaDeRenovacion", () => {
  const guia = (cuerpo: unknown, proveedor = "META_CLOUD") => guiaDeRenovacion(new ErrorApi(422, cuerpo, "/x"), proveedor);

  it("abre en asignar la cuenta, con su id solo si es un número", () => {
    expect(guia({ codigo: "TOKEN_SIN_PERMISOS", cuenta: "123" })).toEqual({ paso: "asignar", cuenta: "123" });
    expect(guia({ codigo: "TOKEN_SIN_PERMISOS", cuenta: "<b>" })).toEqual({ paso: "asignar" });
  });

  it("abre en generar si falta un permiso o el identificador venció, y no aparece con otros errores ni en redes", () => {
    expect(guia({ codigo: "TOKEN_SIN_PERMISOS", faltan: ["whatsapp_business_messaging"] })).toEqual({ paso: "generar" });
    expect(guia({ codigo: "TOKEN_INVALIDO" })).toEqual({ paso: "generar" });
    expect(guia({ codigo: "META_NO_RESPONDE" })).toBeUndefined();
    expect(guia({ codigo: "TOKEN_INVALIDO" }, "META_MESSENGER")).toBeUndefined();
  });
});
