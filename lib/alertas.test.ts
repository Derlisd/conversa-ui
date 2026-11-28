import { describe, expect, it } from "vitest";
import { calcularAlertas, nivelDeTecho, porcentajeDeTecho, type FilaTablero } from "./alertas";

/** Una empresa sana: sin techo, sin canales rotos, sin entregas rendidas. */
function fila(cambios: Partial<FilaTablero> = {}): FilaTablero {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    nombre: "Empresa de prueba",
    slug: "empresa-de-prueba",
    ruc: null,
    estado: "ACTIVO",
    creado_en: "2026-08-02T12:00:00.000Z",
    techo_mensual: null,
    canales: [],
    mensajes_enviados: 0,
    mensajes_fallados: 0,
    entregas_rendidas: 0,
    entregas_rendidas_sin_resolver: 0,
    ...cambios,
  };
}

describe("calcularAlertas: el techo (R10: 80% atención, 100% mal)", () => {
  it("al 80% del techo da una alerta media", () => {
    const alertas = calcularAlertas([fila({ techo_mensual: 100, mensajes_enviados: 80 })]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ clase: "techo", severidad: "media" });
  });

  it("al 100% del techo da una alerta alta", () => {
    const alertas = calcularAlertas([fila({ techo_mensual: 100, mensajes_enviados: 100 })]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ clase: "techo", severidad: "alta" });
  });

  it("pasado el techo sigue siendo alta, y no inventa un porcentaje raro", () => {
    const [alerta] = calcularAlertas([fila({ techo_mensual: 100, mensajes_enviados: 130 })]);
    expect(alerta.severidad).toBe("alta");
    expect(alerta.titulo).toContain("130%");
  });

  it.each([
    [79, null],
    [80, "media"],
    [99, "media"],
    [100, "alta"],
    [101, "alta"],
  ])("los bordes: al %i%% la alerta es %s", (pct, esperada) => {
    const alertas = calcularAlertas([fila({ techo_mensual: 100, mensajes_enviados: pct })]);
    expect(alertas.map((a) => a.severidad)).toEqual(esperada ? [esperada] : []);
    expect(nivelDeTecho(pct)).toBe(esperada);
  });

  it("la barra y la alerta comparten umbral: de 0 a 150% dicen siempre lo mismo", () => {
    // La tabla pinta la barra con `nivelDeTecho`; la alerta usa el mismo. Si alguien
    // volviera a escribir literales en una de las dos, esta tabla se separa.
    for (let pct = 0; pct <= 150; pct++) {
      const fila1 = fila({ techo_mensual: 100, mensajes_enviados: pct });
      const alerta = calcularAlertas([fila1])[0];
      expect(porcentajeDeTecho(pct, 100)).toBe(pct);
      expect(alerta?.severidad ?? null, `al ${pct}%`).toBe(nivelDeTecho(pct));
    }
  });

  it("al 79% no da ninguna alerta", () => {
    expect(calcularAlertas([fila({ techo_mensual: 100, mensajes_enviados: 79 })])).toEqual([]);
  });

  it("el 79,9% no se redondea hacia arriba: sigue sin alerta", () => {
    expect(calcularAlertas([fila({ techo_mensual: 1000, mensajes_enviados: 799 })])).toEqual([]);
  });

  it("techo null no da alerta de techo nunca", () => {
    const alertas = calcularAlertas([fila({ techo_mensual: null, mensajes_enviados: 5_000_000 })]);
    expect(alertas).toEqual([]);
  });

  it("techo 0 tampoco: es ilimitado, no 'cero permitidos'", () => {
    // Si se leyera al revés, esta empresa estaría al 'infinito por ciento' y en rojo.
    const alertas = calcularAlertas([fila({ techo_mensual: 0, mensajes_enviados: 5_000 })]);
    expect(alertas).toEqual([]);
  });

  it("el porcentaje que se escribe en el título es un entero finito", () => {
    const filas = [
      fila({ techo_mensual: 7, mensajes_enviados: 6 }),
      fila({ techo_mensual: 3, mensajes_enviados: 3 }),
      fila({ techo_mensual: 0, mensajes_enviados: 0 }),
      fila({ techo_mensual: null }),
    ];
    for (const a of calcularAlertas(filas)) {
      const pct = Number(/(\d+)%/.exec(a.titulo)?.[1]);
      expect(Number.isFinite(pct)).toBe(true);
      expect(Number.isInteger(pct)).toBe(true);
    }
    expect(calcularAlertas(filas)).toHaveLength(2); // 6/7 y 3/3; las dos ilimitadas no suman
  });
});

describe("calcularAlertas: entregas y canales (últimas 24 h)", () => {
  it("una entrega rendida en 24 h da alerta, con acción hacia las entregas de esa empresa", () => {
    const f = fila({ entregas_rendidas: 1, entregas_rendidas_sin_resolver: 1 });
    const alertas = calcularAlertas([f]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      clase: "entregas",
      severidad: "alta",
      accion: { texto: "Ver entregas", href: `/empresas/${f.id}/entregas` },
    });
  });

  it("SIN nuevas hoy pero con entregas sin resolver, la alerta sigue estando (el caso que antes vencía a las 24 h)", () => {
    const f = fila({ entregas_rendidas: 0, entregas_rendidas_sin_resolver: 23 });
    const alertas = calcularAlertas([f]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ clase: "entregas", severidad: "alta" });
    expect(alertas[0].detalle).toContain("23 entregas sin resolver, ninguna nueva hoy");
  });

  it("dice las dos cifras: sin resolver y nuevas hoy", () => {
    const f = fila({ entregas_rendidas: 4, entregas_rendidas_sin_resolver: 23 });
    expect(calcularAlertas([f])[0].detalle).toContain("23 entregas sin resolver, 4 se rindieron hoy");
    const una = fila({ entregas_rendidas: 1, entregas_rendidas_sin_resolver: 1 });
    expect(calcularAlertas([una])[0].detalle).toContain("1 entrega sin resolver, 1 se rindió hoy");
  });

  it("sin entregas sin resolver no hay alerta, aunque el contador de hoy dijera algo", () => {
    expect(calcularAlertas([fila({ entregas_rendidas: 0, entregas_rendidas_sin_resolver: 0 })])).toEqual([]);
  });

  it("un canal fallando da alerta, con acción hacia los canales de esa empresa", () => {
    const f = fila({ canales: [{ id: "c1", tipo: "WHATSAPP", proveedor: "META_CLOUD", fallando: true }] });
    const alertas = calcularAlertas([f]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      clase: "canal",
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
    });
  });

  it("un canal que no falla no da alerta", () => {
    const f = fila({ canales: [{ id: "c1", tipo: "WHATSAPP", proveedor: "META_CLOUD", fallando: false }] });
    expect(calcularAlertas([f])).toEqual([]);
  });

  it("dos canales fallando de la misma empresa son UNA alerta que los nombra", () => {
    const f = fila({
      canales: [
        { id: "c1", tipo: "WHATSAPP", proveedor: "META_CLOUD", fallando: true },
        { id: "c2", tipo: "SMS", proveedor: "TWILIO_SMS", fallando: true },
      ],
    });
    const alertas = calcularAlertas([f]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].detalle).toContain("WhatsApp");
    expect(alertas[0].detalle).toContain("SMS");
  });
});

describe("calcularAlertas: la lista", () => {
  it("una empresa con tres problemas da tres alertas, no una", () => {
    const f = fila({
      techo_mensual: 100,
      mensajes_enviados: 90,
      entregas_rendidas: 4,
      entregas_rendidas_sin_resolver: 4,
      canales: [{ id: "c1", tipo: "WHATSAPP", proveedor: "META_CLOUD", fallando: true }],
    });
    const alertas = calcularAlertas([f]);
    expect(alertas.map((a) => a.clase).sort()).toEqual(["canal", "entregas", "techo"]);
  });

  it("las alertas altas salen antes que las medias", () => {
    const media = fila({ id: "a", nombre: "Aaa", techo_mensual: 100, mensajes_enviados: 86 });
    const alta = fila({ id: "z", nombre: "Zzz", entregas_rendidas: 2, entregas_rendidas_sin_resolver: 2 });
    const alertas = calcularAlertas([media, alta]); // la media viene primero en la entrada
    expect(alertas.map((a) => a.severidad)).toEqual(["alta", "media"]);
  });

  it("sin ningún problema no hay alertas (y una lista vacía no rompe)", () => {
    expect(calcularAlertas([fila()])).toEqual([]);
    expect(calcularAlertas([])).toEqual([]);
  });

  it("cada alerta dice de qué empresa es", () => {
    const f = fila({ entregas_rendidas: 1, entregas_rendidas_sin_resolver: 1 });
    expect(calcularAlertas([f])[0].empresaId).toBe(f.id);
  });
});
