import { describe, expect, it } from "vitest";
import { agruparPorEmpresa, calcularAlertas, empresasConAlerta, nivelDeTecho, porcentajeDeTecho, type Alerta, type FilaTablero } from "./alertas";

type CanalTablero = FilaTablero["canales"][number];

/** Un canal sano y recién creado: no da ninguna de las alertas nuevas (todavía no pasó el plazo de gracia). */
function canalNuevo(c: Partial<CanalTablero> = {}): CanalTablero {
  return {
    id: "c0",
    tipo: "WHATSAPP",
    proveedor: "EVOLUTION_BAILEYS",
    fallando: false,
    creado_en: new Date().toISOString(),
    chequeo: { estado: "CONECTADO", en: new Date().toISOString(), rancio: false },
    ultimo_entrante_en: null,
    webhook_verificado_en: null,
    ...c,
  };
}

/**
 * Una empresa sana: sin techo, sin canales rotos, sin entregas rendidas. Es de HOY (las alertas de empresa
 * incompleta y de silencio tienen plazo de gracia), así que los tests de las tres clases del Proyecto 2 no
 * cambian: sus aserciones son las de siempre.
 */
function fila(cambios: Omit<Partial<FilaTablero>, "canales"> & { canales?: Partial<CanalTablero>[] } = {}): FilaTablero {
  const { canales = [], ...resto } = cambios;
  return {
    id: "11111111-1111-4111-8111-111111111111",
    nombre: "Empresa de prueba",
    slug: "empresa-de-prueba",
    ruc: null,
    estado: "ACTIVO",
    creado_en: new Date().toISOString(),
    techo_mensual: null,
    mensajes_enviados: 0,
    mensajes_fallados: 0,
    entregas_rendidas: 0,
    entregas_rendidas_sin_resolver: 0,
    personas: 1,
    es_operador_propio: false,
    mensajes_sin_despachar: 0,
    mensajes_sin_despachar_desde: null,
    mensajes_sin_acuse: 0,
    mensajes_sin_acuse_desde: null,
    mensajes_trabados_en_enviado: 0,
    mensajes_trabados_en_enviado_desde: null,
    entregas_sin_intentar: 0,
    entregas_sin_intentar_desde: null,
    ...resto,
    canales: canales.map((c) => canalNuevo(c)),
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

// ───────────────────────── Proyecto 3: alertas que no mienten ─────────────────────────

const AHORA = new Date("2026-11-28T12:00:00.000Z");
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3_600_000).toISOString();
const DIA = 24;

/** Una empresa de hace 10 días con un canal sano y mensajes entrando: no alerta nada. */
function madura(cambios: Omit<Partial<FilaTablero>, "canales"> & { canales?: Partial<CanalTablero>[] } = {}): FilaTablero {
  const { canales, ...resto } = cambios;
  return fila({
    creado_en: hace(10 * DIA),
    ...resto,
    canales: (canales ?? [{}]).map((c) => ({
      creado_en: hace(10 * DIA),
      chequeo: { estado: "CONECTADO", en: hace(0.1), rancio: false },
      ultimo_entrante_en: hace(1),
      ...c,
    })),
  });
}
const chequeo = (estado: CanalTablero["chequeo"]["estado"], rancio = false): CanalTablero["chequeo"] => ({
  estado,
  en: hace(0.1),
  rancio,
});
const calcular = (...filas: FilaTablero[]) => calcularAlertas(filas, AHORA);
const clases = (...filas: FilaTablero[]) => calcular(...filas).map((a) => a.clase);

describe("la fixture madura no alerta (si alertara, los demás tests no probarían lo que dicen)", () => {
  it("una empresa madura y sana no da ninguna alerta", () => {
    expect(calcular(madura())).toEqual([]);
  });
});

describe("canal mudo: lo que el proveedor nos afirmó", () => {
  it("un canal DESCONECTADO alerta alto", () => {
    const [a] = calcular(madura({ canales: [{ chequeo: chequeo("DESCONECTADO") }] }));
    expect(a).toMatchObject({ clase: "canal-mudo", severidad: "alta" });
  });

  it("un canal QR_PENDIENTE alerta medio", () => {
    const [a] = calcular(madura({ canales: [{ chequeo: chequeo("QR_PENDIENTE") }] }));
    expect(a).toMatchObject({ clase: "canal-mudo", severidad: "media" });
  });

  it("DESCONECTADO dice desde cuándo, con la hora del chequeo", () => {
    const f = madura({ canales: [{ chequeo: { estado: "DESCONECTADO", en: hace(5), rancio: false } }] });
    expect(calcular(f)[0].desde).toBe(hace(5));
  });

  it.each(["DESCONOCIDO", "NO_SONDEABLE", "CONECTADO", null] as const)(
    "un canal %s NO genera alerta de canal mudo (alertar 'no se puede saber' en cada canal de Meta sería fatiga pura)",
    (estado) => {
      expect(clases(madura({ canales: [{ chequeo: chequeo(estado) }] }))).not.toContain("canal-mudo");
    },
  );

  it("un DESCONECTADO con la medición rancia NO alerta de canal mudo: una medición vieja no es una medición", () => {
    expect(clases(madura({ canales: [{ chequeo: chequeo("DESCONECTADO", true) }] }))).not.toContain("canal-mudo");
  });
});

describe("canal-falla: no pudimos ni preguntar", () => {
  const f = () => madura({ canales: [{ chequeo: chequeo("FALLA_INTERNA") }] });

  it("FALLA_INTERNA es su propia clase, de severidad media", () => {
    expect(calcular(f())[0]).toMatchObject({ clase: "canal-falla", severidad: "media" });
  });

  it("no es canal mudo: no afirma que el canal del cliente esté caído", () => {
    expect(clases(f())).toEqual(["canal-falla"]);
  });

  it("dice que no se pudo consultar y manda a revisar la configuración y los logs, sin afirmar un bug nuestro", () => {
    const [a] = calcular(f());
    const texto = `${a.titulo} ${a.detalle}`;
    expect(texto).toContain("no se pudo consultar");
    expect(texto).toContain("configuración");
    expect(texto).toContain("logs");
    expect(texto).not.toMatch(/bug|caído|desconectado/i);
  });

  it("con la medición rancia no alerta como canal-falla (alerta la sonda)", () => {
    expect(clases(madura({ canales: [{ chequeo: chequeo("FALLA_INTERNA", true) }] }))).not.toContain("canal-falla");
  });

  it("dice desde cuándo", () => {
    expect(calcular(f())[0].desde).toBe(hace(0.1));
  });
});

describe("sonda: un sondeo rancio es del sistema, no de una empresa", () => {
  const rancio = (id: string, en: string | null = hace(30)): Partial<CanalTablero> => ({ id, chequeo: { estado: "CONECTADO", en, rancio: true } });

  it("tres canales rancios, en dos empresas, dan UNA alerta de sonda con empresaId null", () => {
    const a = madura({ id: "a", canales: [rancio("c1"), rancio("c2")] });
    const b = madura({ id: "b", canales: [rancio("c3")] });
    const sondas = calcular(a, b).filter((x) => x.clase === "sonda");
    expect(sondas).toHaveLength(1);
    expect(sondas[0].empresaId).toBeNull();
  });

  it("dice desde la medición MÁS VIEJA", () => {
    const f = madura({ canales: [rancio("c1", hace(30)), rancio("c2", hace(50))] });
    expect(calcular(f).find((x) => x.clase === "sonda")?.desde).toBe(hace(50));
  });

  it("si ningún canal rancio tiene fecha de chequeo, desde cae a la creación del canal y nunca es null", () => {
    const f = madura({ canales: [rancio("c1", null)] });
    expect(calcular(f).find((x) => x.clase === "sonda")?.desde).toBe(hace(10 * DIA));
  });

  it("sin canales rancios no hay alerta de sonda", () => {
    expect(clases(madura())).not.toContain("sonda");
  });

  it("una empresa del operador con canal rancio también cuenta: la sonda no es de ninguna empresa", () => {
    const f = madura({ es_operador_propio: true, canales: [rancio("c1")] });
    expect(clases(f)).toEqual(["sonda"]);
  });
});

describe("entrante: lo que no está llegando", () => {
  it("un canal que dejó de recibir lo dice, y dice desde el último mensaje", () => {
    const f = madura({ canales: [{ ultimo_entrante_en: hace(30) }] });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "entrante", severidad: "media", desde: hace(30) });
    expect(a.titulo).toContain("dejó de recibir");
  });

  it("uno que nunca recibió se dice distinto, y dice desde la creación del canal", () => {
    const f = madura({ canales: [{ ultimo_entrante_en: null }] });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "entrante", desde: hace(10 * DIA) });
    expect(a.titulo).toContain("nunca recibió");
    expect(a.titulo).not.toContain("dejó de recibir");
  });

  it("el silencio empieza a las 24 horas exactas, no antes", () => {
    expect(clases(madura({ canales: [{ ultimo_entrante_en: hace(23.99) }] }))).toEqual([]);
    expect(clases(madura({ canales: [{ ultimo_entrante_en: hace(24) }] }))).toEqual(["entrante"]);
  });

  it("un canal creado hace menos de 24 horas todavía no tuvo tiempo de recibir: no alerta", () => {
    expect(clases(madura({ canales: [{ creado_en: hace(23.99), ultimo_entrante_en: null }] }))).toEqual([]);
  });

  it("un canal creado hace 24 horas y sin mensajes ya alerta", () => {
    expect(clases(madura({ canales: [{ creado_en: hace(24), ultimo_entrante_en: null }] }))).toEqual(["entrante"]);
  });

  it("un canal de Email o de Webhook no recibe mensajes de clientes: no alerta de silencio", () => {
    expect(clases(madura({ canales: [{ tipo: "EMAIL", ultimo_entrante_en: null }, { tipo: "WEBHOOK", ultimo_entrante_en: null }] }))).toEqual([]);
  });

  it("dos canales mudos de la misma empresa son UNA alerta", () => {
    const f = madura({ canales: [{ id: "c1", ultimo_entrante_en: null }, { id: "c2", ultimo_entrante_en: hace(40) }] });
    expect(clases(f)).toEqual(["entrante"]);
  });

  it("un canal de Meta sin handshake confirmado alerta, con ese texto", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null }] });
    const a = calcular(f).find((x) => x.titulo.includes("handshake") || x.detalle.includes("handshake"));
    expect(a).toMatchObject({ clase: "entrante", desde: hace(10 * DIA) });
    expect(`${a?.titulo} ${a?.detalle}`).toContain("sin handshake confirmado");
  });

  it("un canal de Meta sin handshake que además nunca recibió da UNA alerta: la causa, no el síntoma", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: null }] });
    expect(calcular(f)).toHaveLength(1);
  });

  it("un canal de Meta con el handshake confirmado no alerta por eso", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: hace(5 * DIA) }] });
    expect(JSON.stringify(calcular(f))).not.toContain("handshake");
  });

  it("un canal de Meta recién creado todavía no tuvo tiempo de hacer el handshake", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, creado_en: hace(1), ultimo_entrante_en: hace(0.5) }] });
    expect(calcular(f)).toEqual([]);
  });

  it("un canal que no es de Meta no necesita handshake", () => {
    const f = madura({ canales: [{ proveedor: "EVOLUTION_BAILEYS", webhook_verificado_en: null }] });
    expect(calcular(f)).toEqual([]);
  });
});

describe("mensajes atascados: nuestro error se lee distinto de problema del cliente", () => {
  it("sin-despachar dice que el error es nuestro y que el mensaje no salió de acá", () => {
    const f = madura({ mensajes_sin_despachar: 3, mensajes_sin_despachar_desde: hace(2) });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "sin-despachar", severidad: "alta", desde: hace(2) });
    const texto = `${a.titulo} ${a.detalle}`;
    expect(texto).toContain("error nuestro");
    expect(texto).toContain("no salieron de acá");
    expect(texto).toContain("3");
  });

  it("sin-acuse dice que el proveedor lo aceptó y no volvió a avisar, y no dice que sea error nuestro", () => {
    const f = madura({ mensajes_sin_acuse: 2, mensajes_sin_acuse_desde: hace(5) });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "sin-acuse", desde: hace(5) });
    const texto = `${a.titulo} ${a.detalle}`;
    expect(texto).toContain("proveedor");
    expect(texto).toContain("no volvió a avisar");
    expect(texto).not.toContain("error nuestro");
  });

  it("trabados en ENVIADO alerta con su cifra y desde cuándo", () => {
    const f = madura({ mensajes_trabados_en_enviado: 4, mensajes_trabados_en_enviado_desde: hace(7) });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "trabados", desde: hace(7) });
    expect(`${a.titulo} ${a.detalle}`).toContain("4");
  });

  it("entregas sin intentar alerta (clase entregas), dice que es nuestro y desde cuándo", () => {
    const f = madura({ entregas_sin_intentar: 5, entregas_sin_intentar_desde: hace(9) });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "entregas", severidad: "alta", desde: hace(9) });
    expect(`${a.titulo} ${a.detalle}`).toContain("error nuestro");
  });

  it("con contador en cero no hay ninguna de las cuatro", () => {
    expect(calcular(madura())).toEqual([]);
  });

  it("singular y plural: un mensaje, no '1 mensajes'", () => {
    const f = madura({ mensajes_sin_despachar: 1, mensajes_sin_despachar_desde: hace(2) });
    const [a] = calcular(f);
    expect(`${a.titulo} ${a.detalle}`).not.toContain("1 mensajes");
  });
});

describe("tasa de fallos", () => {
  it("no alerta por debajo del piso de mensajes: 3 de 3 (100 %) no es una tasa", () => {
    expect(clases(madura({ mensajes_enviados: 3, mensajes_fallados: 3 }))).toEqual([]);
  });

  it("justo en el piso sí: 10 de 20 (50 %) alerta alto", () => {
    expect(calcular(madura({ mensajes_enviados: 20, mensajes_fallados: 10 }))[0]).toMatchObject({ clase: "tasa", severidad: "alta" });
  });

  it("un mensaje por debajo del piso (19) no alerta", () => {
    expect(clases(madura({ mensajes_enviados: 19, mensajes_fallados: 19 }))).toEqual([]);
  });

  it.each([
    [100, 24, null],
    [100, 25, "media"],
    [100, 49, "media"],
    [100, 50, "alta"],
    [100, 100, "alta"],
  ])("los bordes: %i enviados, %i fallados es %s", (enviados, fallados, esperada) => {
    const a = calcular(madura({ mensajes_enviados: enviados, mensajes_fallados: fallados }));
    expect(a.map((x) => x.severidad)).toEqual(esperada ? [esperada] : []);
  });

  it("el borde no se redondea: 24,9 % no es 25 %", () => {
    expect(clases(madura({ mensajes_enviados: 1000, mensajes_fallados: 249 }))).toEqual([]);
  });

  it("dice desde cuándo: el inicio del mes en curso (el tablero cuenta el período)", () => {
    const [a] = calcular(madura({ mensajes_enviados: 20, mensajes_fallados: 10 }));
    expect(a.desde).toBe("2026-11-01T03:00:00.000Z");
  });
});

describe("empresa incompleta: UNA alerta por empresa, la de severidad más baja", () => {
  const vieja = (c: Omit<Partial<FilaTablero>, "canales"> & { canales?: Partial<CanalTablero>[] } = {}) =>
    madura({ creado_en: hace(4 * DIA), ...c });

  it("una empresa creada hoy sin canales no alerta; una de hace 4 días sí", () => {
    expect(clases(fila())).toEqual([]);
    expect(clases(vieja({ canales: [] }))).toEqual(["incompleta"]);
  });

  it("el plazo es de 3 días exactos", () => {
    expect(clases(madura({ creado_en: hace(3 * DIA - 0.01), canales: [] }))).toEqual([]);
    expect(clases(madura({ creado_en: hace(3 * DIA), canales: [] }))).toEqual(["incompleta"]);
  });

  it("sin canales y sin personas es UNA sola alerta, que dice las dos cosas", () => {
    const alertas = calcular(vieja({ canales: [], personas: 0 }));
    expect(alertas).toHaveLength(1);
    expect(alertas[0].titulo).toContain("le faltan un canal y personas");
  });

  it("sólo canal: 'le falta un canal'", () => {
    expect(calcular(vieja({ canales: [] }))[0].titulo).toContain("le falta un canal");
  });

  it("sólo personas: 'le faltan personas'", () => {
    expect(calcular(vieja({ personas: 0 }))[0].titulo).toContain("le faltan personas");
  });

  it("nunca es de severidad alta (nadie tiene que atenderla hoy)", () => {
    expect(calcular(vieja({ canales: [], personas: 0 }))[0].severidad).toBe("media");
  });

  it("dice desde cuándo: desde que se creó la empresa", () => {
    expect(calcular(vieja({ canales: [] }))[0].desde).toBe(hace(4 * DIA));
  });

  it("una empresa con canal y personas no es incompleta", () => {
    expect(clases(vieja())).toEqual([]);
  });
});

describe("la empresa del propio operador no es un cliente", () => {
  const propia = () =>
    fila({
      es_operador_propio: true,
      creado_en: hace(40 * DIA),
      canales: [],
      mensajes_enviados: 100,
      mensajes_fallados: 100,
      techo_mensual: 10,
      entregas_rendidas_sin_resolver: 3,
      mensajes_sin_despachar: 2,
      mensajes_sin_despachar_desde: hace(1),
      mensajes_sin_acuse: 2,
      mensajes_sin_acuse_desde: hace(1),
      mensajes_trabados_en_enviado: 2,
      mensajes_trabados_en_enviado_desde: hace(1),
      entregas_sin_intentar: 2,
      entregas_sin_intentar_desde: hace(1),
    });

  it("no genera ninguna alerta de cliente, ni siquiera 'le falta un canal'", () => {
    expect(calcular(propia())).toEqual([]);
  });

  it("la misma empresa, si no fuera la del operador, sí alertaría (el test de arriba no pasa por vacío)", () => {
    expect(calcular({ ...propia(), es_operador_propio: false }).length).toBeGreaterThanOrEqual(8);
  });
});

describe("toda alerta nueva trae desde", () => {
  it("ninguna alerta que no sea de techo tiene desde null, aunque el contador llegue sin fecha", () => {
    const f = madura({
      mensajes_sin_despachar: 1,
      mensajes_sin_acuse: 1,
      mensajes_trabados_en_enviado: 1,
      entregas_sin_intentar: 1,
      mensajes_enviados: 20,
      mensajes_fallados: 20,
      canales: [{ chequeo: chequeo("DESCONECTADO"), ultimo_entrante_en: null }],
      creado_en: hace(10 * DIA),
    });
    const alertas = calcular(f);
    expect(alertas.map((a) => a.clase).sort()).toEqual(["canal-mudo", "entrante", "entregas", "sin-acuse", "sin-despachar", "tasa", "trabados"]);
    expect(alertas.every((a) => a.desde !== null && a.desde !== undefined)).toBe(true);
  });

  it("las clases del Proyecto 2 que no tienen fecha en el tablero dicen null, no inventan una", () => {
    // techo, entregas rendidas y canal fallando: el tablero no trae desde cuándo. Hace falta que la API lo devuelva.
    const f = madura({ techo_mensual: 100, mensajes_enviados: 90, entregas_rendidas_sin_resolver: 1, canales: [{ fallando: true }] });
    const p2 = calcular(f);
    expect(p2.map((a) => a.clase).sort()).toEqual(["canal", "entregas", "techo"]);
    for (const a of p2) expect(a.desde, a.clase).toBeNull();
  });
});

describe("agruparPorEmpresa", () => {
  const alerta = (clase: Alerta["clase"], severidad: Alerta["severidad"], empresaId: string | null): Alerta => ({
    clase,
    severidad,
    titulo: "t",
    detalle: "d",
    accion: { texto: "a", href: "/x" },
    empresaId,
    desde: null,
  });
  const filas = [fila({ id: "a", nombre: "Aaa" }), fila({ id: "b", nombre: "Bbb" }), fila({ id: "c", nombre: "Ccc" })];

  it("agrupa por empresa y pone primero a la que está peor", () => {
    const grupos = agruparPorEmpresa(
      [alerta("incompleta", "media", "a"), alerta("tasa", "alta", "b"), alerta("techo", "media", "b"), alerta("entrante", "media", "c")],
      filas,
    );
    expect(grupos.map((g) => g.nombre)).toEqual(["Bbb", "Aaa", "Ccc"]);
    expect(grupos[0]).toMatchObject({ empresaId: "b", peor: "alta" });
    expect(grupos[0].alertas.map((a) => a.clase)).toEqual(["tasa", "techo"]);
  });

  it("el peor de un grupo es alta si CUALQUIERA lo es, aunque venga después", () => {
    const [g] = agruparPorEmpresa([alerta("techo", "media", "a"), alerta("tasa", "alta", "a")], filas);
    expect(g.peor).toBe("alta");
  });

  it("un grupo sólo de medias es media", () => {
    const [g] = agruparPorEmpresa([alerta("techo", "media", "a")], filas);
    expect(g.peor).toBe("media");
  });

  it("la sonda va en un grupo propio titulado 'El servicio', y primero si su severidad lo pone ahí", () => {
    const grupos = agruparPorEmpresa([alerta("sonda", "alta", null), alerta("tasa", "alta", "b")], filas);
    expect(grupos[0]).toMatchObject({ empresaId: null, nombre: "El servicio" });
  });

  it("la sonda no va primero si hay una empresa peor que ella", () => {
    const grupos = agruparPorEmpresa([alerta("tasa", "alta", "b"), alerta("sonda", "media", null)], filas);
    expect(grupos.map((g) => g.empresaId)).toEqual(["b", null]);
  });

  it("sin alertas no hay grupos", () => {
    expect(agruparPorEmpresa([], filas)).toEqual([]);
  });

  it("calcularAlertas deja la sonda antes que las empresas de su misma severidad", () => {
    const f = madura({ id: "z", mensajes_enviados: 20, mensajes_fallados: 10, canales: [{ chequeo: { estado: "CONECTADO", en: hace(30), rancio: true } }] });
    const grupos = agruparPorEmpresa(calcular(f), [f]);
    expect(grupos.map((g) => g.empresaId)).toEqual([null, "z"]);
  });
});

describe("las tres clases del Proyecto 2 siguen saliendo igual con la forma nueva", () => {
  it("un canal fallando en una empresa madura sigue siendo clase 'canal', alta, con su acción", () => {
    const f = madura({ canales: [{ fallando: true }] });
    expect(calcular(f)[0]).toMatchObject({ clase: "canal", severidad: "alta", accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` } });
  });
});

describe("el encabezado cuenta empresas, no alertas, y no cuenta la del servicio", () => {
  const rancio: Partial<CanalTablero> = { chequeo: { estado: "CONECTADO", en: hace(30), rancio: true } };

  it("una empresa con tres alertas cuenta una vez", () => {
    const f = madura({ mensajes_enviados: 20, mensajes_fallados: 20, mensajes_sin_despachar: 1, mensajes_sin_acuse: 1 });
    expect(calcular(f).length).toBeGreaterThanOrEqual(3);
    expect(empresasConAlerta(calcular(f)).size).toBe(1);
  });

  it("la alerta de la sonda no es una empresa con problema", () => {
    const f = madura({ canales: [rancio] });
    expect(clases(f)).toEqual(["sonda"]);
    expect(empresasConAlerta(calcular(f)).size).toBe(0);
  });

  it("y no deja en el conjunto un null que reordene la tabla", () => {
    const f = madura({ id: "z", mensajes_sin_despachar: 1, canales: [rancio] });
    expect([...empresasConAlerta(calcular(f))]).toEqual(["z"]);
  });
});
