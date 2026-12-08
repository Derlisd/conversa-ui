import { describe, expect, it } from "vitest";
import { cspCopiloto, origenChatwoot } from "./csp-copiloto";

describe("cspCopiloto", () => {
  it("lee el origen del entorno en cada llamada, no una vez", () => {
    expect(cspCopiloto({ CHATWOOT_ORIGEN: "https://chat.a.com" })).toBe("frame-ancestors 'self' https://chat.a.com");
    expect(cspCopiloto({ CHATWOOT_ORIGEN: "https://chat.b.com" })).toBe("frame-ancestors 'self' https://chat.b.com");
  });
  it("normaliza a origen (sin ruta ni barra final)", () => {
    expect(origenChatwoot({ CHATWOOT_ORIGEN: "https://chat.a.com/app/x/" })).toBe("https://chat.a.com");
  });
  it("sin variable o inválida: sólo 'self'", () => {
    expect(cspCopiloto({})).toBe("frame-ancestors 'self'");
    expect(cspCopiloto({ CHATWOOT_ORIGEN: "no es una url" })).toBe("frame-ancestors 'self'");
    expect(cspCopiloto({ CHATWOOT_ORIGEN: "javascript:alert(1)" })).toBe("frame-ancestors 'self'");
  });
  it("cae a NEXT_PUBLIC_CHATWOOT_ORIGEN", () => {
    expect(origenChatwoot({ NEXT_PUBLIC_CHATWOOT_ORIGEN: "http://localhost:3999" })).toBe("http://localhost:3999");
  });
});
