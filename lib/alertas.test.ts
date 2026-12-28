import { describe, expect, it } from "vitest";
import { agruparPorEmpresa, calcularAlertas, empresasConAlerta, nivelDeTecho, porcentajeDeTecho, type Alerta, type ClaseAlerta, type FilaTablero } from "./alertas";

type CanalTablero = FilaTablero["canales"][number];

/** Un canal sano y recién creado: no da ninguna de las alertas nuevas (todavía no pasó el plazo de gracia). */
function canalNuevo(c: Partial<CanalTablero> = {}): CanalTablero {
  return {
    id: "c0",
    tipo: "WHATSAPP",
    proveedor: "EVOLUTION_BAILEYS",
    fallando: false,
    creado_en: new Date().toISOString(),
    chequeo: { estado: "CONECTADO", en: new Date().toISOString(), desde: null, rancio: false },
    fallando_desde: null,
    recibe_entrantes: true,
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
    mensajes_enviados_24h: 0,
    mensajes_fallados_24h: 0,
    entregas_rendidas: 0,
    entregas_rendidas_sin_resolver: 0,
    entregas_rendidas_sin_resolver_desde: null,
    personas: 1,
    es_operador_propio: false,
    mensajes_sin_despachar: 0,
    mensajes_sin_despachar_desde: null,
    mensajes_sin_acuse: 0,
    mensajes_sin_acuse_desde: null,
    mensajes_trabados_en_enviado: 0,
    mensajes_trabados_en_enviado_desde: null,
    entregas_estancadas: 0,
    entregas_estancadas_desde: null,
    costos_asientos_fallidos: 0,
    costos_asientos_fallidos_desde: null,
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
  it("una entrega rendida en 24 h da alerta alta de entregas", () => {
    const f = fila({ entregas_rendidas: 1, entregas_rendidas_sin_resolver: 1 });
    const alertas = calcularAlertas([f]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ clase: "entregas", severidad: "alta" });
  });

  it("el botón de la alerta de entregas sin resolver lleva a la pantalla de webhooks (donde se da de baja el endpoint muerto)", () => {
    const f = fila({ entregas_rendidas: 1, entregas_rendidas_sin_resolver: 1 });
    expect(calcularAlertas([f])[0].accion).toEqual({ texto: "Ver webhooks", href: `/empresas/${f.id}/webhooks` });
  });

  it("la alerta de avisos que nadie intentó entregar sigue llevando a las entregas (es un error nuestro, no un endpoint muerto)", () => {
    const f = fila({ entregas_estancadas: 2, entregas_estancadas_desde: "2026-11-28T10:00:00.000Z" });
    expect(calcularAlertas([f])[0].accion).toEqual({ texto: "Ver entregas", href: `/empresas/${f.id}/entregas` });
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
      chequeo: { estado: "CONECTADO", en: hace(0.1), desde: null, rancio: false },
      ultimo_entrante_en: hace(1),
      ...c,
    })),
  });
}
/** `en` (cuándo se midió) y `desde` (cuándo cambió el estado) a propósito distintos: la alerta tiene que usar `desde`. */
const chequeo = (
  estado: CanalTablero["chequeo"]["estado"],
  rancio = false,
  desde: string | null = hace(72),
): CanalTablero["chequeo"] => ({ estado, en: hace(0.1), desde, rancio });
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

  it("DESCONECTADO dice desde que CAMBIÓ el estado, no desde que se midió (la sonda mide cada 5 minutos)", () => {
    const [a] = calcular(madura({ canales: [{ chequeo: chequeo("DESCONECTADO", false, hace(72)) }] }));
    expect(a.desde).toBe(hace(72));
  });

  it("si el estado nunca cambió desde que se guarda la fecha, desde es null: no cae a la hora del chequeo", () => {
    const [a] = calcular(madura({ canales: [{ chequeo: chequeo("DESCONECTADO", false, null) }] }));
    expect(a.desde).toBeNull();
  });

  it("con DESCONECTADO y QR_PENDIENTE mezclados, el desde es el del DESCONECTADO, aunque el QR sea más viejo", () => {
    const f = madura({
      canales: [
        { id: "c1", chequeo: chequeo("QR_PENDIENTE", false, hace(200)) },
        { id: "c2", chequeo: chequeo("DESCONECTADO", false, hace(10)) },
      ],
    });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "canal-mudo", severidad: "alta", desde: hace(10) });
  });

  it("dos DESCONECTADO: el desde es el más viejo de los dos", () => {
    const f = madura({
      canales: [
        { id: "c1", chequeo: chequeo("DESCONECTADO", false, hace(10)) },
        { id: "c2", chequeo: chequeo("DESCONECTADO", false, hace(50)) },
      ],
    });
    expect(calcular(f)[0].desde).toBe(hace(50));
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

describe("canal-mudo: el texto no esconde ningún canal, concuerda y dice CUÁL canal es", () => {
  const texto = (a: Alerta) => `${a.titulo} | ${a.detalle}`;
  const meta = { proveedor: "META_CLOUD" };
  const evo = { proveedor: "EVOLUTION_BAILEYS" };

  it("con un DESCONECTADO y dos esperando QR, el texto nombra a los TRES grupos (los QR no quedan invisibles)", () => {
    const f = madura({
      canales: [
        { id: "c1", tipo: "WHATSAPP", ...meta, chequeo: chequeo("DESCONECTADO") },
        { id: "c2", tipo: "SMS", proveedor: "TWILIO_SMS", chequeo: chequeo("QR_PENDIENTE") },
        { id: "c3", tipo: "EMAIL", proveedor: "SMTP", chequeo: chequeo("QR_PENDIENTE") },
      ],
    });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "canal-mudo", severidad: "alta" });
    expect(texto(a)).toContain("WhatsApp (Meta)");
    expect(texto(a)).toContain("SMS (Twilio)");
    expect(texto(a)).toContain("Email (SMTP)");
    expect(a.titulo).toContain("3 canales");
  });

  it("en ese caso dice qué es cada cosa: uno desconectado, dos esperando el QR", () => {
    const f = madura({
      canales: [
        { id: "c1", tipo: "WHATSAPP", ...meta, chequeo: chequeo("DESCONECTADO") },
        { id: "c2", tipo: "SMS", proveedor: "TWILIO_SMS", chequeo: chequeo("QR_PENDIENTE") },
        { id: "c3", tipo: "EMAIL", proveedor: "SMTP", chequeo: chequeo("QR_PENDIENTE") },
      ],
    });
    const [a] = calcular(f);
    expect(a.titulo).toContain("1 desconectado");
    expect(a.titulo).toContain("2 esperan el QR");
    expect(a.detalle).toContain("Además, SMS (Twilio), Email (SMTP) no están vinculados todavía");
  });

  it("un solo DESCONECTADO: singular y dice cuál", () => {
    const [a] = calcular(madura({ canales: [{ tipo: "WHATSAPP", ...meta, chequeo: chequeo("DESCONECTADO") }] }));
    expect(a.detalle).toContain("WhatsApp (Meta) no está conectado");
  });

  it("dos DESCONECTADO de tipos distintos: plural ('no están conectados') y nombra los dos", () => {
    const f = madura({
      canales: [
        { id: "c1", tipo: "WHATSAPP", ...meta, chequeo: chequeo("DESCONECTADO") },
        { id: "c2", tipo: "SMS", proveedor: "TWILIO_SMS", chequeo: chequeo("DESCONECTADO") },
      ],
    });
    const [a] = calcular(f);
    expect(a.detalle).toContain("WhatsApp (Meta)");
    expect(a.detalle).toContain("SMS (Twilio)");
    expect(a.detalle).toContain("no están conectados");
    expect(a.detalle).not.toContain("no está conectado");
  });

  it("dos WhatsApp del mismo proveedor desconectados: no se colapsan en uno solo, dice '2'", () => {
    const f = madura({
      canales: [
        { id: "c1", tipo: "WHATSAPP", ...evo, chequeo: chequeo("DESCONECTADO") },
        { id: "c2", tipo: "WHATSAPP", ...evo, chequeo: chequeo("DESCONECTADO") },
      ],
    });
    const [a] = calcular(f);
    expect(a.detalle).toContain("2 WhatsApp (Evolution)");
    expect(a.detalle).toContain("no están conectados");
  });

  it("sólo QR: singular y plural, con el canal identificado", () => {
    const uno = calcular(madura({ canales: [{ tipo: "WHATSAPP", ...evo, chequeo: chequeo("QR_PENDIENTE") }] }))[0];
    expect(uno.detalle).toContain("WhatsApp (Evolution) no está vinculado todavía");
    const dos = calcular(
      madura({
        canales: [
          { id: "c1", tipo: "WHATSAPP", ...evo, chequeo: chequeo("QR_PENDIENTE") },
          { id: "c2", tipo: "WHATSAPP", ...meta, chequeo: chequeo("QR_PENDIENTE") },
        ],
      }),
    )[0];
    expect(dos.detalle).toContain("WhatsApp (Evolution)");
    expect(dos.detalle).toContain("WhatsApp (Meta)");
    expect(dos.detalle).toContain("no están vinculados todavía");
  });

  it("canal-falla también dice cuál canal es y concuerda", () => {
    const uno = calcular(madura({ canales: [{ tipo: "WHATSAPP", ...meta, chequeo: chequeo("FALLA_INTERNA") }] }))[0];
    expect(uno.detalle).toContain("WhatsApp (Meta)");
    const dos = calcular(
      madura({
        canales: [
          { id: "c1", tipo: "WHATSAPP", ...meta, chequeo: chequeo("FALLA_INTERNA") },
          { id: "c2", tipo: "SMS", proveedor: "TWILIO_SMS", chequeo: chequeo("FALLA_INTERNA") },
        ],
      }),
    )[0];
    expect(dos.detalle).toContain("SMS (Twilio)");
  });

  it("canal (mensajes fallando) y entrante identifican el canal, no sólo el tipo", () => {
    const rota = calcular(madura({ canales: [{ tipo: "WHATSAPP", ...evo, fallando: true }] }))[0];
    expect(rota.detalle).toContain("WhatsApp (Evolution)");
    const muda = calcular(madura({ canales: [{ tipo: "WHATSAPP", ...evo, ultimo_entrante_en: hace(30) }] }))[0];
    expect(muda.detalle).toContain("WhatsApp (Evolution)");
  });

  it("un proveedor que la consola no conoce se dice tal cual, no se esconde", () => {
    const [a] = calcular(madura({ canales: [{ tipo: "WHATSAPP", proveedor: "NUEVO_PROV", chequeo: chequeo("DESCONECTADO") }] }));
    expect(a.detalle).toContain("WhatsApp (NUEVO_PROV)");
  });
});

describe("canal-sin-respuesta: un canal sondeable que lleva más de una hora sin contestarnos", () => {
  const desconocido = (desde: string | null, rancio = false) => ({ chequeo: chequeo("DESCONOCIDO", rancio, desde) });
  const f = (desde: string | null, rancio = false) => madura({ canales: [desconocido(desde, rancio)] });

  it("justo en la hora (60 min) alerta, en media", () => {
    expect(calcular(f(hace(1)))[0]).toMatchObject({ clase: "canal-sin-respuesta", severidad: "media" });
  });
  it("un minuto antes (59 min) no alerta: un parpadeo no es un problema", () => {
    expect(clases(f(hace(59 / 60)))).toEqual([]);
  });
  it("dice desde cuándo CAMBIÓ el estado (no cuándo medimos)", () => {
    expect(calcular(f(hace(5)))[0].desde).toBe(hace(5));
  });
  it("sin 'desde' (no sabemos desde cuándo) NO dispara: no hay forma de saber que pasó la hora", () => {
    expect(clases(f(null))).toEqual([]);
  });
  it("con la medición rancia no alerta como canal-sin-respuesta (alerta la sonda)", () => {
    expect(clases(f(hace(5), true))).toEqual(["sonda"]);
  });
  it("NO_SONDEABLE no alerta nunca, por viejo que sea: es una propiedad del proveedor, no una falla", () => {
    expect(clases(madura({ canales: [{ chequeo: chequeo("NO_SONDEABLE", false, hace(500)) }] }))).toEqual([]);
  });
  it("CONECTADO viejo no alerta", () => {
    expect(clases(madura({ canales: [{ chequeo: chequeo("CONECTADO", false, hace(500)) }] }))).toEqual([]);
  });
  it("el texto NO afirma que el canal está caído: dice que no pudimos consultarlo", () => {
    const a = calcular(madura({ canales: [{ tipo: "WHATSAPP", proveedor: "EVOLUTION_BAILEYS", ...desconocido(hace(5)) }] }))[0];
    const texto = `${a.titulo} ${a.detalle}`;
    expect(a.titulo).toContain("No pudimos consultar un canal de Empresa de prueba");
    expect(a.detalle).toContain("WhatsApp (Evolution)");
    expect(texto).not.toMatch(/ca[ií]d|desconectad|no anda|no funciona/);
    expect(a.accion).toEqual({ texto: "Ver canales", href: expect.stringContaining("/canales") });
  });
  it("dos canales: plural, y el desde es el más viejo", () => {
    const a = calcular(madura({ canales: [{ id: "c1", ...desconocido(hace(5)) }, { id: "c2", ...desconocido(hace(9)) }] }))[0];
    expect(a.titulo).toContain("No pudimos consultar 2 canales de Empresa de prueba");
    expect(a.desde).toBe(hace(9));
  });
  it("con un canal sin 'desde' y otro con, el que no sabe no ensucia la fecha del otro", () => {
    const a = calcular(madura({ canales: [{ id: "c1", ...desconocido(null) }, { id: "c2", ...desconocido(hace(9)) }] }));
    expect(a).toHaveLength(1);
    expect(a[0].titulo).toContain("un canal");
    expect(a[0].desde).toBe(hace(9));
  });
  it("no duplica con entrante: un canal que no contesta y nunca recibió es UNA fila, no dos", () => {
    expect(clases(madura({ canales: [{ ...desconocido(hace(5)), ultimo_entrante_en: null }] }))).toEqual(["canal-sin-respuesta"]);
  });
  it("pero un DESCONOCIDO reciente (aún no alerta) no suprime entrante", () => {
    expect(clases(madura({ canales: [{ ...desconocido(hace(0.1)), ultimo_entrante_en: null }] }))).toEqual(["entrante"]);
  });
});

describe("credencial-rechazada: el proveedor nos AFIRMÓ que la credencial no sirve (el token vencido del §2.1)", () => {
  const rechazada = (desde: string | null = hace(0.1), rancio = false) => ({ chequeo: chequeo("CREDENCIAL_RECHAZADA", rancio, desde) });

  it("alerta ALTA desde el primer sondeo: no espera ninguna hora", () => {
    expect(calcular(madura({ canales: [rechazada(hace(0.01))] }))[0]).toMatchObject({ clase: "credencial-rechazada", severidad: "alta" });
  });
  it("dice desde cuándo CAMBIÓ el estado, y con 'desde' null es null (no se inventa)", () => {
    expect(calcular(madura({ canales: [rechazada(hace(7))] }))[0].desde).toBe(hace(7));
    expect(calcular(madura({ canales: [rechazada(null)] }))[0].desde).toBeNull();
  });
  it("dice qué hacer (renovar la credencial del canal) y que el rechazo viene del proveedor", () => {
    const a = calcular(madura({ canales: [{ tipo: "WHATSAPP", proveedor: "EVOLUTION_BAILEYS", ...rechazada() }] }))[0];
    expect(a.titulo).toBe("El proveedor rechazó las credenciales de un canal de Empresa de prueba");
    expect(a.detalle).toContain("WhatsApp (Evolution)");
    expect(a.detalle).toContain("Renovar la credencial del canal");
  });
  it("no se lee como un error nuestro ni como un canal desconectado", () => {
    const a = calcular(madura({ canales: [rechazada()] }))[0];
    const texto = `${a.titulo} ${a.detalle}`;
    expect(texto).not.toMatch(/error nuestro|desconectad|caíd/);
  });
  it("plural: cuenta los canales", () => {
    const a = calcular(madura({ canales: [{ id: "c1", ...rechazada(hace(5)) }, { id: "c2", ...rechazada(hace(9)) }] }))[0];
    expect(a.titulo).toBe("El proveedor rechazó las credenciales de 2 canales de Empresa de prueba");
    expect(a.desde).toBe(hace(9));
  });
  it("con la medición rancia no se afirma: alerta la sonda", () => {
    expect(clases(madura({ canales: [rechazada(hace(5), true)] }))).toEqual(["sonda"]);
  });
  it("el botón lleva a los canales, donde está 'Renovar credenciales'", () => {
    const f = madura({ canales: [rechazada()] });
    expect(calcular(f)[0].accion).toEqual({ texto: "Renovar credenciales", href: `/empresas/${f.id}/canales` });
  });
  it("suprime entrante del mismo canal: una fila por causa", () => {
    expect(clases(madura({ canales: [{ ...rechazada(), ultimo_entrante_en: null }] }))).toEqual(["credencial-rechazada"]);
  });
  it("suprime canal (mensajes fallando) del mismo canal: los mensajes fallan POR la credencial", () => {
    expect(clases(madura({ canales: [{ ...rechazada(), fallando: true }] }))).toEqual(["credencial-rechazada"]);
  });
  it("pero un canal que falla y NO tiene la credencial rechazada sigue avisando de canal", () => {
    expect(clases(madura({ canales: [{ id: "c1", ...rechazada() }, { id: "c2", fallando: true }] })).sort()).toEqual(["canal", "credencial-rechazada"]);
  });
});

describe("tasa y credencial-rechazada: se suprime por ATRIBUIBILIDAD, no por severidad", () => {
  const rechazado = (id: string) => ({ id, fallando: true, chequeo: chequeo("CREDENCIAL_RECHAZADA", false, hace(5)) });
  const cifras = { mensajes_enviados_24h: 100, mensajes_fallados_24h: 60 };

  it("un solo canal y está rechazado: la tasa de la empresa ES la de ese canal, una fila (la credencial)", () => {
    expect(clases(madura({ ...cifras, canales: [rechazado("c1")] }))).toEqual(["credencial-rechazada"]);
  });
  it("dos canales, uno rechazado: salen las dos (la tasa dice cuánto del total se cae, que la otra no dice)", () => {
    expect(clases(madura({ ...cifras, canales: [rechazado("c1"), { id: "c2" }] })).sort()).toEqual(["credencial-rechazada", "tasa"]);
  });
  it("dos canales, los dos rechazados: también las dos (es la cantidad de canales lo que decide, no cuántos fallan)", () => {
    expect(clases(madura({ ...cifras, canales: [rechazado("c1"), rechazado("c2")] })).sort()).toEqual(["credencial-rechazada", "tasa"]);
  });
  it("un solo canal que NO está rechazado: la tasa sigue (sólo la credencial rechazada es la misma causa)", () => {
    expect(clases(madura({ ...cifras, canales: [{ id: "c1", fallando: true }] }))).toEqual(["tasa"]);
  });
  it("un solo canal rechazado pero con la medición rancia: no se afirma, la tasa sigue", () => {
    const c = { id: "c1", fallando: true, chequeo: chequeo("CREDENCIAL_RECHAZADA", true, hace(5)) };
    expect(clases(madura({ ...cifras, canales: [c] })).sort()).toEqual(["sonda", "tasa"]);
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

  it("dice desde que cambió el estado, no desde que se midió", () => {
    expect(calcular(f())[0].desde).toBe(hace(72));
  });

  it("sin fecha de cambio, desde es null", () => {
    const sin = madura({ canales: [{ chequeo: chequeo("FALLA_INTERNA", false, null) }] });
    expect(calcular(sin)[0].desde).toBeNull();
  });
});

describe("sonda: un sondeo rancio es del sistema, no de una empresa", () => {
  const rancio = (id: string, en: string | null = hace(30)): Partial<CanalTablero> => ({ id, chequeo: { estado: "CONECTADO", en, desde: null, rancio: true } });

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

  it("si ningún canal rancio tiene fecha de chequeo, desde es null: NO cae a la creación del canal (esa fecha no es de la sonda)", () => {
    const f = madura({ canales: [rancio("c1", null)] });
    expect(calcular(f).find((x) => x.clase === "sonda")?.desde).toBeNull();
  });

  it("con un canal sin medir y otro medido, el desde es el del medido (el que no sabe no ensucia ni borra la fecha)", () => {
    const f = madura({ canales: [rancio("c1", null), rancio("c2", hace(50))] });
    expect(calcular(f).find((x) => x.clase === "sonda")?.desde).toBe(hace(50));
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

  it("un canal que no recibe entrantes (lo dice la API) no genera alerta de silencio, aunque nunca haya recibido", () => {
    expect(clases(madura({ canales: [{ recibe_entrantes: false, ultimo_entrante_en: null }] }))).toEqual([]);
  });

  it("y uno que sí recibe, con los mismos datos, alerta (el test de arriba no pasa por vacío)", () => {
    expect(clases(madura({ canales: [{ recibe_entrantes: true, ultimo_entrante_en: null }] }))).toEqual(["entrante"]);
  });

  it("un canal que no recibe tampoco alerta de handshake, aunque sea de Meta", () => {
    expect(clases(madura({ canales: [{ recibe_entrantes: false, proveedor: "META_CLOUD", webhook_verificado_en: null }] }))).toEqual([]);
  });

  it.each(["DESCONECTADO", "FALLA_INTERNA"] as const)("un canal %s no genera además una alerta de entrante: son dos filas para una causa", (estado) => {
    const f = madura({ canales: [{ chequeo: chequeo(estado), ultimo_entrante_en: null }] });
    expect(clases(f)).not.toContain("entrante");
  });

  it("con la sonda caída (medición RANCIA) NO reaparece entrante: cuando no sabemos nada corresponde menos ruido, no más (M1)", () => {
    const f = madura({ canales: [{ chequeo: chequeo("DESCONECTADO", true), ultimo_entrante_en: null }] });
    expect(clases(f)).toEqual(["sonda"]);
  });

  it("tampoco el handshake de Meta ni el 'dejó de recibir' de un canal rancio: lo cubre la alerta de la sonda", () => {
    const sinHandshake = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, chequeo: chequeo("CONECTADO", true) }] });
    expect(clases(sinHandshake)).toEqual(["sonda"]);
    const dejo = madura({ canales: [{ ultimo_entrante_en: hace(40), chequeo: chequeo("CONECTADO", true) }] });
    expect(clases(dejo)).toEqual(["sonda"]);
  });

  it("una sonda caída no multiplica alertas: el mismo canal pasa de 1 alerta (vigente) a 1 alerta (rancio), no a 2", () => {
    const vigente = calcular(madura({ canales: [{ chequeo: chequeo("DESCONECTADO"), ultimo_entrante_en: null }] }));
    const rancio = calcular(madura({ canales: [{ chequeo: chequeo("DESCONECTADO", true), ultimo_entrante_en: null }] }));
    expect(vigente).toHaveLength(1);
    expect(rancio).toHaveLength(1);
  });

  it("un canal CONECTADO que nunca recibió sigue alertando", () => {
    expect(clases(madura({ canales: [{ chequeo: chequeo("CONECTADO"), ultimo_entrante_en: null }] }))).toEqual(["entrante"]);
  });

  it("dos canales mudos de la misma empresa son UNA alerta", () => {
    const f = madura({ canales: [{ id: "c1", ultimo_entrante_en: null }, { id: "c2", ultimo_entrante_en: hace(40) }] });
    expect(clases(f)).toEqual(["entrante"]);
  });

  it("Instagram o Messenger sin suscripción alerta aunque antes haya recibido: la suscripción se pudo caer al reactivarlo", () => {
    const f = madura({ canales: [{ tipo: "MESSENGER", proveedor: "META_MESSENGER", webhook_verificado_en: null, ultimo_entrante_en: hace(1) }] });
    expect(JSON.stringify(calcular(f))).toContain("sin registro de handshake");
    const conRegistro = madura({ canales: [{ tipo: "MESSENGER", proveedor: "META_MESSENGER", webhook_verificado_en: hace(2), ultimo_entrante_en: hace(1) }] });
    expect(clases(conRegistro)).toEqual([]);
  });

  it.each([["INSTAGRAM", "META_INSTAGRAM"], ["MESSENGER", "META_MESSENGER"]])("un canal de %s sin suscripción registrada también alerta", (tipo, proveedor) => {
    const f = madura({ canales: [{ tipo, proveedor, webhook_verificado_en: null, ultimo_entrante_en: null }] });
    expect(JSON.stringify(calcular(f))).toContain("sin registro de handshake");
  });

  it("un canal de Meta sin handshake confirmado alerta, con ese texto", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: null }] });
    const a = calcular(f).find((x) => x.titulo.includes("handshake") || x.detalle.includes("handshake"));
    expect(a).toMatchObject({ clase: "entrante", desde: hace(10 * DIA) });
    expect(a?.titulo).toContain("sin registro de handshake");
  });

  it("un canal de Meta sin handshake que además nunca recibió da UNA alerta: la causa, no el síntoma", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: null }] });
    expect(calcular(f)).toHaveLength(1);
  });

  it("el detalle dice lo que sabemos: 'no tenemos registro', no 'Meta nunca confirmó'", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: null }] });
    expect(calcular(f)[0].detalle).toContain("no tenemos registro de que Meta haya confirmado el webhook");
  });

  it("y aclara que los canales anteriores al registro aparecen así, para que sea una pregunta ('verificá este canal') y no una afirmación", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: null }] });
    expect(calcular(f)[0].detalle).toContain("Los canales creados antes de que empezáramos a guardarlo aparecen así: verificá este canal");
  });

  it("no afirma que Meta nunca confirmó (NULL es 'no lo registramos', no 'no ocurrió')", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: null }] });
    expect(calcular(f)[0].detalle).not.toMatch(/nunca confirmó|no puede avisar/);
  });

  it("con evidencia en contra NO sale: si entraron mensajes por el canal, el webhook funciona", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: hace(1) }] });
    expect(clases(f)).toEqual([]);
  });

  it("con evidencia en contra y el último entrante viejo, sale la de 'dejó de recibir', NO la del handshake", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, ultimo_entrante_en: hace(40) }] });
    const alertas = calcular(f);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].titulo).toContain("dejó de recibir");
    expect(JSON.stringify(alertas)).not.toContain("handshake");
  });

  it("el handshake tiene 24 horas de gracia exactas: a las 23,99 no alerta y a las 24 sí", () => {
    const meta = (horas: number) => madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: null, creado_en: hace(horas), ultimo_entrante_en: null }] });
    expect(clases(meta(23.99))).toEqual([]);
    expect(clases(meta(24))).toEqual(["entrante"]);
  });

  it("un canal de Meta con el handshake confirmado no alerta por eso", () => {
    const f = madura({ canales: [{ proveedor: "META_CLOUD", webhook_verificado_en: hace(5 * DIA), ultimo_entrante_en: null }] });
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

  it("sin-acuse es de severidad media (el proveedor ya lo aceptó: nadie tiene que correr)", () => {
    const f = madura({ mensajes_sin_acuse: 2, mensajes_sin_acuse_desde: hace(5) });
    expect(calcular(f)[0].severidad).toBe("media");
  });

  it("trabados es de severidad media", () => {
    const f = madura({ mensajes_trabados_en_enviado: 4, mensajes_trabados_en_enviado_desde: hace(7) });
    expect(calcular(f)[0].severidad).toBe("media");
  });

  it("trabados dice de quién es: entre nosotros y el proveedor, no del cliente, y a dónde mirar", () => {
    const f = madura({ mensajes_trabados_en_enviado: 4, mensajes_trabados_en_enviado_desde: hace(7) });
    const [a] = calcular(f);
    expect(a.detalle).toContain("entre nosotros y el proveedor, no del cliente");
    expect(a.detalle).toContain("nuestros logs");
  });

  it("trabados en ENVIADO alerta con su cifra y desde cuándo", () => {
    const f = madura({ mensajes_trabados_en_enviado: 4, mensajes_trabados_en_enviado_desde: hace(7) });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "trabados", desde: hace(7) });
    expect(`${a.titulo} ${a.detalle}`).toContain("4");
  });

  it("entregas sin intentar alerta (clase entregas), dice que es nuestro y desde cuándo", () => {
    const f = madura({ entregas_estancadas: 5, entregas_estancadas_desde: hace(9) });
    const [a] = calcular(f);
    expect(a).toMatchObject({ clase: "entregas", severidad: "alta", desde: hace(9) });
    expect(`${a.titulo} ${a.detalle}`).toContain("error nuestro");
  });

  it("estancadas: no afirma que nunca se intentó (cubre también la que tuvo un intento y se quedó sin avanzar)", () => {
    const [a] = calcular(madura({ entregas_estancadas: 2, entregas_estancadas_desde: hace(9) }));
    const texto = `${a.titulo} ${a.detalle}`;
    expect(texto).not.toMatch(/nadie llegó|no se intent|nunca se intent/);
  });

  it("estancadas: dice que la entrega no avanza, y que es un error nuestro", () => {
    const [a] = calcular(madura({ entregas_estancadas: 1, entregas_estancadas_desde: hace(9) }));
    expect(a.titulo).toContain("1 aviso a Empresa de prueba lleva sin avanzar");
    expect(a.detalle).toContain("no avanza");
  });

  it("deuda 76: cobros de Meta aparcados por el libro alertan (alta, error nuestro, con desde)", () => {
    const [a] = calcular(madura({ costos_asientos_fallidos: 3, costos_asientos_fallidos_desde: hace(5) }));
    expect(a).toMatchObject({ clase: "libro-costos", severidad: "alta", desde: hace(5), empresaId: "11111111-1111-4111-8111-111111111111" });
    expect(a.titulo).toContain("3 cobros de Meta de Empresa de prueba quedaron fuera del libro de costos");
    expect(a.detalle).toContain("error nuestro");
    expect(a.accion.href).toBe("/empresas/11111111-1111-4111-8111-111111111111/costos");
  });

  it("deuda 76: un solo cobro, en singular; sin aparcados no alerta", () => {
    const [a] = calcular(madura({ costos_asientos_fallidos: 1, costos_asientos_fallidos_desde: hace(5) }));
    expect(a.titulo).toContain("1 cobro de Meta de Empresa de prueba quedó fuera");
    expect(calcular(madura({}))).toEqual([]);
  });

  it("estancadas: plural", () => {
    const [a] = calcular(madura({ entregas_estancadas: 3, entregas_estancadas_desde: hace(9) }));
    expect(a.titulo).toContain("3 avisos a Empresa de prueba llevan sin avanzar");
  });

  it("entregas rendidas y estancadas en la misma empresa son dos alertas distintas, que se distinguen por el texto", () => {
    const f = madura({
      entregas_rendidas_sin_resolver: 2,
      entregas_rendidas_sin_resolver_desde: hace(30),
      entregas_estancadas: 5,
      entregas_estancadas_desde: hace(9),
    });
    const alertas = calcular(f).filter((a) => a.clase === "entregas");
    expect(alertas).toHaveLength(2);
    const rendidas = alertas.find((a) => a.detalle.includes("agotaron los reintentos"));
    const sinIntentar = alertas.find((a) => a.titulo.includes("sin avanzar"));
    expect(rendidas?.desde).toBe(hace(30));
    expect(sinIntentar?.desde).toBe(hace(9));
    expect(rendidas?.detalle).not.toContain("error nuestro");
    expect(sinIntentar?.detalle).toContain("error nuestro");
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
    expect(clases(madura({ mensajes_enviados_24h: 3, mensajes_fallados_24h: 3 }))).toEqual([]);
  });

  it("justo en el piso sí: 10 de 20 (50 %) alerta alto", () => {
    expect(calcular(madura({ mensajes_enviados_24h: 20, mensajes_fallados_24h: 10 }))[0]).toMatchObject({ clase: "tasa", severidad: "alta" });
  });

  it("un mensaje por debajo del piso (19) no alerta", () => {
    expect(clases(madura({ mensajes_enviados_24h: 19, mensajes_fallados_24h: 19 }))).toEqual([]);
  });

  it.each([
    [100, 24, null],
    [100, 25, "media"],
    [100, 49, "media"],
    [100, 50, "alta"],
    [100, 100, "alta"],
  ])("los bordes: %i enviados, %i fallados es %s", (enviados, fallados, esperada) => {
    const a = calcular(madura({ mensajes_enviados_24h: enviados, mensajes_fallados_24h: fallados }));
    expect(a.map((x) => x.severidad)).toEqual(esperada ? [esperada] : []);
  });

  it("el borde no se redondea: 24,9 % no es 25 %", () => {
    expect(clases(madura({ mensajes_enviados_24h: 1000, mensajes_fallados_24h: 249 }))).toEqual([]);
  });

  it("dice sobre qué ventana habla: las últimas 24 h, no 'este mes'", () => {
    const [a] = calcular(madura({ mensajes_enviados_24h: 100, mensajes_fallados_24h: 30 }));
    expect(a.titulo).toBe("El 30% de los mensajes de Empresa de prueba fallaron en las últimas 24 h");
    expect(a.detalle).toBe("30 de 100 mensajes salientes en las últimas 24 h.");
    expect(`${a.titulo} ${a.detalle}`).not.toContain("mes");
  });

  it("no lleva 'desde': una ventana móvil no tiene inicio (el texto ya dice 24 h) y una fecha suelta se leería como 'desde ayer'", () => {
    const [a] = calcular(madura({ mensajes_enviados_24h: 20, mensajes_fallados_24h: 10 }));
    expect(a.desde).toBeNull();
  });

  it("mira las 24 h y NO el mes: 900 fallos sobre 100 mil del mes, todos de hoy, es una emergencia (0,9 % del mes)", () => {
    const [a] = calcular(madura({ mensajes_enviados: 100_000, mensajes_fallados: 900, mensajes_enviados_24h: 900, mensajes_fallados_24h: 900 }));
    expect(a).toMatchObject({ clase: "tasa", severidad: "alta" });
  });

  it("y el mes alto con hoy sano no alerta: las cifras del mes son del techo, no de la tasa", () => {
    expect(clases(madura({ mensajes_enviados: 100_000, mensajes_fallados: 90_000, mensajes_enviados_24h: 500, mensajes_fallados_24h: 0 }))).toEqual([]);
  });
});

describe("canal y tasa avisan de la misma causa: la tasa manda (§2.5: un fallo suelto es ruido, un 90 % es una emergencia)", () => {
  const rota = [{ fallando: true, fallando_desde: hace(5) }];

  it("bajo el piso (19 mensajes) un fallo suelto avisa, pero NO en alta: es información", () => {
    const a = calcular(madura({ mensajes_enviados_24h: 19, mensajes_fallados_24h: 19, canales: rota }));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ clase: "canal", severidad: "media" });
  });

  it("sobre el piso con tasa MEDIA: una sola fila, la tasa, en media (el canal se suprime)", () => {
    const a = calcular(madura({ mensajes_enviados_24h: 100, mensajes_fallados_24h: 25, canales: rota }));
    expect(a.map((x) => [x.clase, x.severidad])).toEqual([["tasa", "media"]]);
  });

  it("sobre el piso con tasa ALTA: una sola fila, la tasa, en alta", () => {
    const a = calcular(madura({ mensajes_enviados_24h: 100, mensajes_fallados_24h: 50, canales: rota }));
    expect(a.map((x) => [x.clase, x.severidad])).toEqual([["tasa", "alta"]]);
  });

  it("justo en el piso (20) con tasa alta ya manda la tasa", () => {
    const a = calcular(madura({ mensajes_enviados_24h: 20, mensajes_fallados_24h: 10, canales: rota }));
    expect(a.map((x) => x.clase)).toEqual(["tasa"]);
  });

  it("sobre el piso pero con la tasa de 24 h baja (1 de 1000) el canal sigue avisando, en media", () => {
    const a = calcular(madura({ mensajes_enviados_24h: 1000, mensajes_fallados_24h: 1, canales: rota }));
    expect(a.map((x) => [x.clase, x.severidad])).toEqual([["canal", "media"]]);
  });

  it("un fallo suelto nunca es alta: sólo la tasa escala", () => {
    for (const enviados of [0, 19, 20, 1000]) {
      for (const a of calcular(madura({ mensajes_enviados_24h: enviados, mensajes_fallados_24h: 0, canales: rota }))) {
        expect(a.severidad, `${enviados} enviados`).toBe("media");
      }
    }
  });

  it("un canal que no funciona entre varios sanos: la tasa de la EMPRESA queda baja (10 %) y el canal igual avisa, en media", () => {
    const a = calcular(madura({ mensajes_enviados_24h: 1000, mensajes_fallados_24h: 100, canales: [{ id: "c1", fallando: true }, { id: "c2" }, { id: "c3" }] }));
    expect(a.map((x) => [x.clase, x.severidad])).toEqual([["canal", "media"]]);
  });

  it("la supresión es por empresa: la tasa de una no calla el canal de otra", () => {
    const conTasa = madura({ mensajes_enviados_24h: 100, mensajes_fallados_24h: 60, canales: rota });
    const otra = madura({ id: "22222222-2222-4222-8222-222222222222", canales: rota });
    expect(clases(conTasa, otra).sort()).toEqual(["canal", "tasa"]);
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
      mensajes_enviados_24h: 100,
      mensajes_fallados_24h: 100,
      techo_mensual: 10,
      entregas_rendidas_sin_resolver: 3,
      mensajes_sin_despachar: 2,
      mensajes_sin_despachar_desde: hace(1),
      mensajes_sin_acuse: 2,
      mensajes_sin_acuse_desde: hace(1),
      mensajes_trabados_en_enviado: 2,
      mensajes_trabados_en_enviado_desde: hace(1),
      entregas_estancadas: 2,
      entregas_estancadas_desde: hace(1),
    });

  it("no genera ninguna alerta de cliente, ni siquiera 'le falta un canal'", () => {
    expect(calcular(propia())).toEqual([]);
  });

  it("la misma empresa, si no fuera la del operador, sí alertaría (el test de arriba no pasa por vacío)", () => {
    expect(calcular({ ...propia(), es_operador_propio: false }).length).toBeGreaterThanOrEqual(8);
  });
});

describe("una empresa SUSPENDIDA está apagada a propósito: no alerta", () => {
  const suspendida = (c: Partial<FilaTablero> = {}) =>
    fila({
      estado: "SUSPENDIDO",
      creado_en: hace(40 * DIA),
      canales: [],
      mensajes_enviados: 100,
      mensajes_enviados_24h: 100,
      mensajes_fallados_24h: 100,
      techo_mensual: 10,
      entregas_rendidas_sin_resolver: 3,
      mensajes_sin_despachar: 2,
      mensajes_sin_despachar_desde: hace(1),
      mensajes_sin_acuse: 2,
      mensajes_sin_acuse_desde: hace(1),
      mensajes_trabados_en_enviado: 2,
      mensajes_trabados_en_enviado_desde: hace(1),
      entregas_estancadas: 2,
      entregas_estancadas_desde: hace(1),
      ...c,
    });

  it("no genera ninguna alerta, ni 'le falta un canal' con su botón 'Agregar canal'", () => {
    expect(calcular(suspendida())).toEqual([]);
  });

  it("la misma empresa ACTIVA sí alertaría (el test de arriba no pasa por vacío)", () => {
    expect(calcular(suspendida({ estado: "ACTIVO" })).length).toBeGreaterThanOrEqual(8);
  });

  it("con canales (caído, fallando) tampoco alerta", () => {
    const f = suspendida({
      canales: [{ id: "c1", fallando: true, chequeo: chequeo("DESCONECTADO") }].map((c) => canalNuevo(c)),
    });
    expect(calcular(f)).toEqual([]);
  });

  it("la medición rancia de sus canales SÍ cuenta para la sonda: es del sistema, no de la empresa", () => {
    const f = suspendida({ canales: [canalNuevo({ chequeo: chequeo("CONECTADO", true) })] });
    expect(clases(f)).toEqual(["sonda"]);
  });

  it("una empresa suspendida no oculta las alertas de otra activa", () => {
    const activa = madura({ id: "22222222-2222-4222-8222-222222222222", personas: 0 });
    expect(clases(suspendida(), activa)).toEqual(["incompleta"]);
  });
});

describe("toda alerta nueva trae desde", () => {
  const completa = () =>
    madura({
      mensajes_sin_despachar: 1,
      mensajes_sin_despachar_desde: hace(2),
      mensajes_sin_acuse: 1,
      mensajes_sin_acuse_desde: hace(3),
      mensajes_trabados_en_enviado: 1,
      mensajes_trabados_en_enviado_desde: hace(4),
      entregas_estancadas: 1,
      entregas_estancadas_desde: hace(5),
      mensajes_enviados: 20,
      mensajes_enviados_24h: 20,
      mensajes_fallados_24h: 20,
      canales: [{ chequeo: chequeo("DESCONECTADO"), ultimo_entrante_en: null }],
    });

  it("el fixture dispara seis clases (si no, los tests de abajo no prueban nada)", () => {
    // `entrante` no está: el canal DESCONECTADO la suprime (una sola fila para una causa).
    expect(calcular(completa()).map((a) => a.clase).sort()).toEqual(["canal-mudo", "entregas", "sin-acuse", "sin-despachar", "tasa", "trabados"]);
  });

  it("ninguna trae desde undefined", () => {
    for (const a of calcular(completa())) expect(a.desde, a.clase).not.toBeUndefined();
  });

  it("ninguna trae desde null cuando el dato existe (salvo la tasa, que es una ventana móvil y no tiene inicio)", () => {
    for (const a of calcular(completa()).filter((x) => x.clase !== "tasa")) expect(a.desde, a.clase).not.toBeNull();
  });

  it("un contador que llega sin fecha da desde null: no inventa un 'desde hoy'", () => {
    const f = madura({ mensajes_sin_despachar: 1, mensajes_sin_acuse: 1, mensajes_trabados_en_enviado: 1, entregas_estancadas: 1 });
    const alertas = calcular(f);
    expect(alertas).toHaveLength(4);
    for (const a of alertas) expect(a.desde, a.clase).toBeNull();
  });

  it("techo no lleva fecha y no se le inventa una: es un contador mensual", () => {
    const [a] = calcular(madura({ techo_mensual: 100, mensajes_enviados: 90 }));
    expect(a).toMatchObject({ clase: "techo", desde: null });
  });

  it("entregas rendidas toma la fecha de la API", () => {
    const [a] = calcular(madura({ entregas_rendidas_sin_resolver: 1, entregas_rendidas_sin_resolver_desde: hace(30) }));
    expect(a).toMatchObject({ clase: "entregas", desde: hace(30) });
  });

  it("entregas rendidas sin fecha da null", () => {
    expect(calcular(madura({ entregas_rendidas_sin_resolver: 1 }))[0].desde).toBeNull();
  });

  it("canal fallando toma el primer fallo visto (el más viejo de los canales que lo saben)", () => {
    const f = madura({ canales: [{ id: "c1", fallando: true, fallando_desde: hace(5) }, { id: "c2", fallando: true, fallando_desde: hace(20) }, { id: "c3", fallando: true }] });
    expect(calcular(f)[0]).toMatchObject({ clase: "canal", desde: hace(20) });
  });

  it("canal fallando sin fecha da null", () => {
    expect(calcular(madura({ canales: [{ fallando: true }] }))[0].desde).toBeNull();
  });

  it("y se rotula como primer fallo visto, no como inicio del problema (la ventana es de 24 h)", () => {
    const [a] = calcular(madura({ canales: [{ fallando: true, fallando_desde: hace(5) }] }));
    expect(a.desdeRotulo).toBe("Primer fallo visto el");
  });
});

describe("cada clase con desde lo rotula según lo que su fecha SIGNIFICA (la cuarta mentira)", () => {
  /**
   * Una entrada por clase, y es un `Record`: una clase nueva no compila hasta que alguien decida qué significa su fecha.
   * `null`: la clase no lleva fecha (un contador mensual). El rótulo por defecto de la pantalla es "Desde el", y sólo es
   * verdad cuando la fecha es cuándo EMPEZÓ el problema; una ventana de medición o un primer fallo visto NO lo son.
   */
  const ROTULO: Record<ClaseAlerta, string | null> = {
    techo: null,
    entregas: "Desde el",
    canal: "Primer fallo visto el",
    "canal-mudo": "Desde el",
    "canal-falla": "Desde el",
    "canal-sin-respuesta": "Desde el",
    "credencial-rechazada": "Desde el",
    entrante: "Desde el",
    "sin-despachar": "Desde el",
    "sin-acuse": "Desde el",
    trabados: "Desde el",
    "libro-costos": "Desde el",
    tasa: null,
    incompleta: "Desde el",
    sonda: "Desde el",
    borrados: "Desde el",
  };
  const todas = () => [
    ...calcular(
      madura({
        techo_mensual: 100,
        mensajes_enviados: 90,
        entregas_rendidas_sin_resolver: 1,
        entregas_rendidas_sin_resolver_desde: hace(30),
        mensajes_sin_despachar: 1,
        mensajes_sin_despachar_desde: hace(2),
        mensajes_sin_acuse: 1,
        mensajes_sin_acuse_desde: hace(3),
        mensajes_trabados_en_enviado: 1,
        mensajes_trabados_en_enviado_desde: hace(4),
        costos_asientos_fallidos: 1,
        costos_asientos_fallidos_desde: hace(6),
        borrados_sin_resolver: 1,
        borrados_sin_resolver_desde: hace(200),
        personas: 0,
        canales: [{ id: "c1", fallando: true, fallando_desde: hace(5) }, { id: "c2", chequeo: chequeo("DESCONECTADO") }, { id: "c3", chequeo: chequeo("FALLA_INTERNA") }],
      }),
    ),
    // `tasa` sola: con una tasa que dispara, `canal` se suprime.
    ...calcular(madura({ mensajes_enviados_24h: 100, mensajes_fallados_24h: 30 })),
    ...calcular(madura({ canales: [{ ultimo_entrante_en: hace(30) }] })),
    ...calcular(madura({ canales: [{ chequeo: chequeo("CONECTADO", true) }] })),
    ...calcular(madura({ canales: [{ chequeo: chequeo("DESCONOCIDO", false, hace(5)) }] })),
    ...calcular(madura({ canales: [{ chequeo: chequeo("CREDENCIAL_RECHAZADA", false, hace(5)) }] })),
  ];

  it("el fixture dispara las quince clases (si falta una, el test de abajo no la mira)", () => {
    expect([...new Set(todas().map((a) => a.clase))].sort()).toEqual(Object.keys(ROTULO).sort());
  });

  it.each(Object.entries(ROTULO))("%s se lee '%s'", (clase, rotulo) => {
    const delaClase = todas().filter((a) => a.clase === clase);
    expect(delaClase.length).toBeGreaterThan(0);
    for (const a of delaClase) {
      if (rotulo === null) expect(a.desde, clase).toBeNull();
      else expect(a.desdeRotulo ?? "Desde el", clase).toBe(rotulo);
    }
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

  // Dos clientes pueden llamarse igual: en la base de desarrollo ya hay tres "Colas SA". Con el nombre
  // solo, el operador ve dos encabezados idénticos y la agrupación falla en lo único que existe para
  // contestar -- qué empresa está rota.
  it("dos empresas con el MISMO nombre quedan distinguibles por su slug", () => {
    const mismoNombre = [fila({ id: "x", nombre: "Colas SA", slug: "colas-uno" }), fila({ id: "y", nombre: "Colas SA", slug: "colas-dos" })];
    const grupos = agruparPorEmpresa([alerta("techo", "media", "x"), alerta("techo", "media", "y")], mismoNombre);
    expect(grupos.map((g) => g.nombre)).toEqual(["Colas SA", "Colas SA"]);
    expect(grupos.map((g) => g.slug)).toEqual(["colas-uno", "colas-dos"]);
  });

  it("el grupo de la sonda no tiene slug: 'El servicio' no es una empresa", () => {
    const [g] = agruparPorEmpresa([alerta("sonda", "alta", null)], filas);
    expect(g.slug).toBeNull();
  });

  it("calcularAlertas deja la sonda antes que las empresas de su misma severidad", () => {
    const f = madura({ id: "z", mensajes_enviados_24h: 20, mensajes_fallados_24h: 10, canales: [{ chequeo: { estado: "CONECTADO", en: hace(30), desde: null, rancio: true } }] });
    const grupos = agruparPorEmpresa(calcular(f), [f]);
    expect(grupos.map((g) => g.empresaId)).toEqual([null, "z"]);
  });
});

describe("las tres clases del Proyecto 2 siguen saliendo igual con la forma nueva", () => {
  it("un canal fallando en una empresa madura sigue siendo clase 'canal', con su acción (media: sólo la tasa escala, §2.5)", () => {
    const f = madura({ canales: [{ fallando: true }] });
    expect(calcular(f)[0]).toMatchObject({ clase: "canal", severidad: "media", accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` } });
  });
});

describe("el encabezado cuenta empresas, no alertas, y no cuenta la del servicio", () => {
  const rancio: Partial<CanalTablero> = { chequeo: { estado: "CONECTADO", en: hace(30), desde: null, rancio: true } };

  it("una empresa con tres alertas cuenta una vez", () => {
    const f = madura({ mensajes_enviados_24h: 20, mensajes_fallados_24h: 20, mensajes_sin_despachar: 1, mensajes_sin_acuse: 1 });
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

describe("nombreDeCanal", () => {
  it("dice tipo y proveedor con palabras, y lo desconocido tal cual", async () => {
    const { nombreDeCanal } = await import("./alertas");
    expect(nombreDeCanal("WHATSAPP", "META_CLOUD")).toBe("WhatsApp (Meta)");
    expect(nombreDeCanal("WHATSAPP", "EVOLUTION_BAILEYS")).toBe("WhatsApp (Evolution)");
    expect(nombreDeCanal("SMS", "TWILIO_SMS")).toBe("SMS (Twilio)");
    expect(nombreDeCanal("EMAIL", "SMTP")).toBe("Email (SMTP)");
    expect(nombreDeCanal("OTRO", "RARO")).toBe("OTRO (RARO)");
  });
});

describe("pedidos de borrado sin resolver", () => {
  const vencidos = { borrados_sin_resolver: 2, borrados_sin_resolver_desde: hace(24 * 9) };
  it("con pedidos de más de 7 días avisa en alta, desde el más viejo", () => {
    const [a] = calcular(fila(vencidos));
    expect(a).toMatchObject({ clase: "borrados", severidad: "alta", desde: vencidos.borrados_sin_resolver_desde, titulo: "Empresa de prueba tiene 2 pedidos de borrado sin resolver" });
    expect(a.detalle).toContain("más de 7 días");
  });
  it("una empresa suspendida o la propia también: el pedido es de una persona, no del servicio", () => {
    expect(calcular(fila({ ...vencidos, estado: "SUSPENDIDO" })).map((a) => a.clase)).toEqual(["borrados"]);
    expect(calcular(fila({ ...vencidos, es_operador_propio: true })).map((a) => a.clase)).toEqual(["borrados"]);
  });
  it("sin ninguno, o con una API que no lo manda, no dice nada", () => {
    expect(calcular(fila({ borrados_sin_resolver: 0 }), fila())).toEqual([]);
  });
});
