import { describe, expect, it } from "vitest";
import { ErrorApi } from "./api";
import { errorDeRenovacion } from "./error-de-renovacion";

const texto = (cuerpo: unknown) => errorDeRenovacion(new ErrorApi(422, cuerpo, "/x"), "META_CLOUD");

describe("errorDeRenovacion: TOKEN_SIN_PERMISOS", () => {
  it("nombra solo el permiso que falta, sin repetir textos de afuera", () => {
    const t = texto({ codigo: "TOKEN_SIN_PERMISOS", faltan: ["whatsapp_business_messaging", "<script>"] });
    expect(t).toContain("le falta el permiso whatsapp_business_messaging.");
    expect(t).not.toContain("script");
    expect(t).not.toContain("Asignar activos");
  });

  it("si los permisos están, manda a asignar la cuenta de WhatsApp al usuario del sistema", () => {
    expect(texto({ codigo: "TOKEN_SIN_PERMISOS" })).toContain("«Asignar activos»");
  });
});
