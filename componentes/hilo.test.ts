import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calcularHilo, Hilo, PAUSA_LARGA_MS, TOPE_INTENTOS, ZONA, type EstadoEntrega, type IntentoDetalle } from "./hilo";

const CREADA = "2026-11-27T09:14:02.000Z";
const t = (segundos: number) => new Date(Date.parse(CREADA) + segundos * 1000).toISOString();
const falla = (segundos: number, status: number | null = 500, error = "HTTP 500"): IntentoDetalle => ({ status, error, creado_en: t(segundos) });
const exito = (segundos: number): IntentoDetalle => ({ status: 200, error: null, creado_en: t(segundos) });

/** Los cinco intentos del mockup: el backoff exponencial real (2, 4, 8, 16 s) más lo que tardó cada POST. */
const CINCO = [falla(1), falla(3), falla(7), falla(15), falla(31)];

const render = (intentos: IntentoDetalle[], estado: EstadoEntrega, extra: { contados?: number; ultimoError?: string | null } = {}) =>
  renderToStaticMarkup(createElement(Hilo, { intentos, creadoEn: CREADA, estado, ...extra }));
const etiqueta = (html: string) => /aria-label="([^"]*)"/.exec(html)?.[1] ?? "";
const cuenta = (html: string, marca: string) => html.split(marca).length - 1;

describe("calcularHilo: la posición es el tiempo real", () => {
  it("posiciona cada nodo por su tiempo real desde la creación", () => {
    const { nodos } = calcularHilo({ intentos: CINCO, creadoEn: CREADA, estado: "RENDIDA" });
    // Primero la cantidad: un `every` sobre un arreglo vacío es `true` y esta aserción no probaría nada.
    expect(nodos).toHaveLength(5);
    expect(nodos.map((n) => n.ms)).toEqual([1000, 3000, 7000, 15_000, 31_000]);
    // El eje va de la creación al último intento: el último ocupa toda la zona y los demás, su fracción exacta.
    expect(nodos.map((n) => n.x)).toEqual([1000, 3000, 7000, 15_000, 31_000].map((ms) => (ms / 31_000) * ZONA));
    // Y NO parejo: la separación entre nodos es el backoff, no un dibujo uniforme.
    const saltos = nodos.slice(1).map((n, i) => n.x - nodos[i].x);
    expect(new Set(saltos.map((s) => s.toFixed(3))).size).toBe(saltos.length);
  });

  it("el hilo lleva esos mismos nodos en el SVG, cada uno con su tiempo", () => {
    const html = render(CINCO, "RENDIDA");
    expect(cuenta(html, 'data-nodo="intento"')).toBe(5);
    expect(cuenta(html, 'data-nodo="origen"')).toBe(1);
    for (const ms of [1000, 3000, 7000, 15_000, 31_000]) expect(html).toContain(`data-ms="${ms}"`);
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).toContain('role="img"');
  });

  it("las marcas de tiempo que quedarían pisadas se escalonan en dos filas", () => {
    const { nodos } = calcularHilo({ intentos: CINCO, creadoEn: CREADA, estado: "RENDIDA" });
    // 1 s y 3 s caen a ~41 unidades (< la separación mínima): la segunda baja. Los demás tienen lugar.
    expect(nodos.map((n) => n.fila)).toEqual([0, 1, 0, 0, 0]);
  });

  it("cualquier 2xx es un intento entregado, no sólo el 200", () => {
    const { nodos } = calcularHilo({ intentos: [falla(1), { status: 204, error: null, creado_en: t(3) }], creadoEn: CREADA, estado: "ENTREGADA" });
    expect(nodos.map((n) => n.ok)).toEqual([false, true]);
  });

  it("un tiempo anterior a la creación (reloj desfasado) no dibuja a la izquierda del origen", () => {
    const { nodos } = calcularHilo({ intentos: [falla(-5), falla(10)], creadoEn: CREADA, estado: "RENDIDA" });
    expect(nodos.map((n) => n.ms)).toEqual([0, 10_000]);
    expect(nodos[0].x).toBe(0);
  });

  it("los intentos se dibujan por tiempo aunque lleguen desordenados", () => {
    const { nodos } = calcularHilo({ intentos: [falla(7), falla(1), falla(3)], creadoEn: CREADA, estado: "PENDIENTE" });
    expect(nodos.map((n) => n.ms)).toEqual([1000, 3000, 7000]);
  });
});

describe("Hilo: lo que no tiene intentos", () => {
  it("una entrega sin intentos dibuja un hilo vacío con su leyenda, no se rompe", () => {
    const html = render([], "RENDIDA", { contados: 5 });
    expect(html).toContain('role="img"');
    expect(cuenta(html, 'data-nodo="intento"')).toBe(0);
    expect(cuenta(html, 'data-nodo="origen"')).toBe(1);
    expect(html).not.toMatch(/NaN|Infinity|undefined/);
    // Dice la verdad en palabras, en el dibujo y en la etiqueta: hay un contador (5) pero ningún registro de cuándo.
    expect(etiqueta(html)).toContain("Sin intentos registrados");
    expect(etiqueta(html)).toContain("5 intentos");
    expect(html).toContain("sin registro de intentos");
  });

  it("una entrega pendiente sin intentos no dice que algo falló: dice que todavía no se intentó", () => {
    const html = render([], "PENDIENTE", { contados: 0 });
    expect(etiqueta(html)).toContain("todavía no se intentó");
    expect(etiqueta(html)).not.toContain("contados");
  });

  it("sin intentos y con un motivo propio de la entrega, lo dice sin copiar el texto crudo", () => {
    const html = render([], "RENDIDA", { contados: 0, ultimoError: "destino no permitido (dns)" });
    expect(etiqueta(html)).toContain("destino no permitido");
    const hostil = render([], "RENDIDA", { contados: 0, ultimoError: "texto-hostil-del-tercero" });
    expect(hostil).not.toContain("texto-hostil-del-tercero");
  });
});

describe("Hilo: un intento", () => {
  it("un solo intento exitoso dibuja dos nodos, no una línea de cero largo", () => {
    const { nodos, segmentos } = calcularHilo({ intentos: [exito(0.4)], creadoEn: CREADA, estado: "ENTREGADA" });
    expect(nodos).toHaveLength(1);
    expect(segmentos).toHaveLength(1);
    expect(segmentos[0].x2 - segmentos[0].x1).toBeGreaterThan(0);
    const html = render([exito(0.4)], "ENTREGADA");
    expect(cuenta(html, "data-nodo=")).toBe(2); // el origen y el intento
    expect(etiqueta(html)).toContain("Un intento");
    expect(etiqueta(html)).toContain("Entregada en el intento 1");
  });

  it("un intento que cerró en el mismo instante de la creación tampoco da una línea de cero largo", () => {
    const { segmentos } = calcularHilo({ intentos: [exito(0)], creadoEn: CREADA, estado: "ENTREGADA" });
    expect(segmentos).toHaveLength(1);
    expect(segmentos[0].x2 - segmentos[0].x1).toBeGreaterThan(0);
  });
});

describe("Hilo: el aria-label dice lo que el dibujo muestra", () => {
  it("el aria-label dice la cantidad de intentos y el error final", () => {
    const e = etiqueta(render(CINCO, "RENDIDA"));
    expect(e).toContain("Cinco intentos");
    expect(e).toContain("31 s");
    expect(e).toContain("todos fallaron con HTTP 500");
    expect(e).toContain("Se rindió");
  });

  it("si los errores cambian, el último es el que se nombra", () => {
    const intentos = [falla(1), falla(3, null, "The operation was aborted due to timeout")];
    const e = etiqueta(render(intentos, "RENDIDA"));
    expect(e).toContain("Dos intentos");
    expect(e).toContain("el último falló por tiempo de espera agotado");
    expect(e).toContain("HTTP 500");
  });

  it("una entrega que falló y después entró dice en qué intento", () => {
    const e = etiqueta(render([falla(1), falla(3), exito(7)], "ENTREGADA"));
    expect(e).toContain("Tres intentos");
    expect(e).toContain("Entregada en el intento 3");
    expect(e).toContain("antes: HTTP 500");
    expect(e).toContain("7 s");
  });

  it("nunca copia el texto crudo de un error", () => {
    const html = render([falla(1, null, "secreto-xyz-no-debe-salir")], "RENDIDA");
    expect(html).not.toContain("secreto-xyz-no-debe-salir");
    expect(etiqueta(html)).toContain("no se pudo conectar");
  });
});

describe("Hilo: el corte de una entrega rendida", () => {
  it("una entrega rendida marca el corte en el último intento real", () => {
    const hilo = calcularHilo({ intentos: CINCO, creadoEn: CREADA, estado: "RENDIDA" });
    expect(hilo.corte).not.toBeNull();
    // El corte está donde cerró el ÚLTIMO intento (31 s), no en la creación (0) ni en el borde del eje.
    expect(hilo.corte!.ms).toBe(31_000);
    expect(hilo.corte!.x).toBe(hilo.nodos.at(-1)!.x);
    expect(hilo.corte!.x).toBeGreaterThan(0);
    const html = render(CINCO, "RENDIDA");
    expect(cuenta(html, "data-corte=")).toBe(1);
    expect(html).toContain('data-corte="31000"');
  });

  it("el corte se mueve con el último intento, no con la creación", () => {
    const tarde = calcularHilo({ intentos: [falla(1), falla(2), falla(90)], creadoEn: CREADA, estado: "RENDIDA" });
    expect(tarde.corte!.ms).toBe(90_000);
    const temprano = calcularHilo({ intentos: [falla(1), falla(2)], creadoEn: CREADA, estado: "RENDIDA" });
    expect(temprano.corte!.ms).toBe(2000);
  });

  it("sólo las rendidas tienen corte", () => {
    for (const estado of ["ENTREGADA", "PENDIENTE", "CANCELADA"] as const) {
      expect(calcularHilo({ intentos: CINCO, creadoEn: CREADA, estado }).corte, estado).toBeNull();
    }
    expect(cuenta(render([exito(1)], "ENTREGADA"), "data-corte=")).toBe(0);
  });

  it("una rendida sin intentos no inventa un corte", () => {
    expect(calcularHilo({ intentos: [], creadoEn: CREADA, estado: "RENDIDA" }).corte).toBeNull();
  });
});

describe("Hilo: no afirma 'estos son todos' si no lo son", () => {
  const muchos = (n: number) => Array.from({ length: n }, (_, i) => falla(i + 1));

  it(`con ${TOPE_INTENTOS} intentos (el tope de la API) avisa que puede haber más antiguos`, () => {
    const html = render(muchos(TOPE_INTENTOS), "RENDIDA");
    expect(etiqueta(html)).toContain(`últimos ${TOPE_INTENTOS}`);
    expect(etiqueta(html)).toContain("pueden faltar");
    expect(html).toContain("data-truncado");
  });

  it("con uno menos que el tope no lo dice", () => {
    const html = render(muchos(TOPE_INTENTOS - 1), "RENDIDA");
    expect(etiqueta(html)).not.toContain("últimos");
    expect(html).not.toContain("data-truncado");
  });

  it("si el contador es mayor que los registros, dice cuántos hay de cuántos", () => {
    const e = etiqueta(render([falla(1), falla(3)], "RENDIDA", { contados: 5 }));
    expect(e).toContain("2 de los 5");
  });

  it("si hay más registros que el contador (la entrega se reintentó a mano), no lo toma por una falta", () => {
    const html = render(CINCO, "PENDIENTE", { contados: 1 });
    expect(etiqueta(html)).not.toContain("de los");
  });
});

describe("Hilo: cada estado dice su veredicto", () => {
  it("pendiente: el próximo intento todavía no ocurrió", () => {
    const html = render([falla(1)], "PENDIENTE");
    expect(etiqueta(html)).toContain("Sigue pendiente");
    expect(html).toContain("data-futuro");
  });
  it("cancelada: no hubo nada que reintentar", () => {
    expect(etiqueta(render([], "CANCELADA", { contados: 0 }))).toContain("cancelada");
  });
});

describe("Hilo: una pausa larga (reintento a mano horas después) no aplasta lo demás", () => {
  const DOS_HORAS = 2 * 3600;
  const reintentada = [...CINCO, falla(DOS_HORAS + 0.6), falla(DOS_HORAS + 2.9)];

  it("a escala pura los cinco primeros caerían amontonados en el origen; con la ruptura quedan legibles", () => {
    const { nodos, rupturas } = calcularHilo({ intentos: reintentada, creadoEn: CREADA, estado: "RENDIDA" });
    expect(nodos).toHaveLength(7);
    expect(rupturas).toHaveLength(1);
    const aEscalaPura = (31 / (DOS_HORAS + 2.9)) * ZONA;
    expect(aEscalaPura, "a escala pura el 5.º nodo caería a menos de 3 unidades del origen").toBeLessThan(3);
    expect(nodos[4].x, "con la ruptura el 5.º nodo tiene su lugar").toBeGreaterThan(100);
    // Los tiempos siguen siendo reales aunque la posición se comprima.
    expect(nodos.map((n) => n.ms)).toEqual([1000, 3000, 7000, 15_000, 31_000, (DOS_HORAS + 0.6) * 1000, (DOS_HORAS + 2.9) * 1000]);
    // Antes de la pausa, la escala sigue siendo proporcional.
    expect(nodos[1].x / nodos[4].x).toBeCloseTo(3000 / 31_000, 6);
  });

  it("la ruptura va entre el 5.º y el 6.º nodo, dice cuánto duró, y los nodos posteriores se rotulan por su salto", () => {
    const { nodos, rupturas } = calcularHilo({ intentos: reintentada, creadoEn: CREADA, estado: "RENDIDA" });
    expect(rupturas[0]).toMatchObject({ despuesDeIntento: 5, x1: nodos[4].x, x2: nodos[5].x });
    expect(rupturas[0].ms).toBeGreaterThan(PAUSA_LARGA_MS);
    expect(nodos.map((n) => n.marca)).toEqual(["1 s", "3 s", "7 s", "15 s", "31 s", "", "+2,3 s"]);
    const html = render(reintentada, "RENDIDA");
    expect(html).toContain("data-ruptura=");
    expect(html).toContain("después");
  });

  it("el aria-label dice cuánto pasó entre el intento 5 y el 6, y cuántos intentos son", () => {
    const e = etiqueta(render(reintentada, "RENDIDA"));
    expect(e).toContain("Siete intentos");
    expect(e).toContain("Entre el intento 5 y el 6 pasaron 1 h 59 min");
  });

  it("sin pausa larga no hay ruptura", () => {
    expect(calcularHilo({ intentos: CINCO, creadoEn: CREADA, estado: "RENDIDA" }).rupturas).toHaveLength(0);
    expect(cuenta(render(CINCO, "RENDIDA"), "data-ruptura=")).toBe(0);
  });

  it("el corte de una rendida sigue en el último intento real, también tras la ruptura", () => {
    const h = calcularHilo({ intentos: reintentada, creadoEn: CREADA, estado: "RENDIDA" });
    expect(h.corte!.ms).toBe((DOS_HORAS + 2.9) * 1000);
    expect(h.corte!.x).toBe(h.nodos[6].x);
  });
});

describe("Hilo: el umbral de la pausa larga, fijado con literales (no con la constante que vigila)", () => {
  it("son 10 minutos", () => expect(PAUSA_LARGA_MS).toBe(600_000));
  const rupturas = (segundosDeHueco: number) => calcularHilo({ intentos: [falla(1), falla(1 + segundosDeHueco)], creadoEn: CREADA, estado: "RENDIDA" }).rupturas.length;
  it("599 y 600 s entre intentos no son una pausa; 601 s sí", () => {
    expect(rupturas(599)).toBe(0);
    expect(rupturas(600)).toBe(0);
    expect(rupturas(601)).toBe(1);
  });
  it("tampoco 20 s ni 1 min lo son, y 1 h sí", () => {
    expect(rupturas(20)).toBe(0);
    expect(rupturas(60)).toBe(0);
    expect(rupturas(3600)).toBe(1);
  });
  it("la espera antes del PRIMER intento no se llama 'intento 0'", () => {
    const e = etiqueta(render([falla(15 * 60 + 1)], "PENDIENTE"));
    expect(e).toContain("Tardó 15 min 01 s en el primer intento.");
    expect(e).not.toContain("intento 0");
  });
});

describe("Hilo: la cuenta junto al dibujo sale de las mismas filas que el dibujo", () => {
  const res = (intentos: IntentoDetalle[], estado: EstadoEntrega, contados?: number) => calcularHilo({ intentos, creadoEn: CREADA, estado, contados }).resumen;
  it("una reintentada a mano: contador 2 y 7 filas dice 7, no 2", () => {
    const siete = [...CINCO, falla(7200), falla(7202)];
    expect(res(siete, "RENDIDA", 2)).toBe("7 intentos");
  });
  it("con un creado_en inválido cuenta lo que el dibujo muestra", () => {
    const rota: IntentoDetalle = { status: 500, error: "HTTP 500", creado_en: "no-es-fecha" };
    const h = calcularHilo({ intentos: [falla(1), rota], creadoEn: CREADA, estado: "RENDIDA", contados: 2 });
    expect(h.nodos).toHaveLength(1);
    expect(h.resumen).toBe("1 intento");
  });
  it("en el tope dice 50+, y sin filas dice el contador y que no hay registro", () => {
    expect(res(Array.from({ length: TOPE_INTENTOS }, (_, i) => falla(i + 1)), "RENDIDA", 5)).toBe("50+ intentos");
    expect(res([], "RENDIDA", 5)).toBe("5 contados, sin registro");
  });
});

describe("Hilo: lo que el texto no puede dejar de decir", () => {
  it("una pendiente con contador pero sin filas no dice 'todavía no se intentó'", () => {
    const e = etiqueta(render([], "PENDIENTE", { contados: 3 }));
    expect(e).not.toContain("todavía no se intentó");
    expect(e).toContain("3 intentos");
  });
  it("contador igual a las filas no dice 'de los'", () => {
    expect(etiqueta(render([falla(1), falla(3)], "RENDIDA", { contados: 2 }))).not.toContain("de los");
  });
  it("el caso mixto dice qué falló antes y cómo cerró el último intento", () => {
    const e = etiqueta(render([falla(1), falla(3, null, "timeout"), falla(9, 502, "HTTP 502")], "RENDIDA"));
    expect(e).toContain("antes: HTTP 500 y sin respuesta a tiempo; el último falló con HTTP 502");
    expect(e).toContain("Se rindió: el último intento cerró a los 9 s de recibida.");
  });
  it("el veredicto visible lleva el ordinal y el motivo", () => {
    expect(render([falla(1), falla(3), exito(7)], "ENTREGADA")).toContain("entregada al 3.º intento");
    expect(render(CINCO, "RENDIDA")).toContain("se rindió · HTTP 500");
  });
  it("el tono: rendida vacía en rojo, cancelada en atención", () => {
    expect(render([], "RENDIDA", { contados: 0 })).toContain('data-tono="mal"');
    expect(render([], "CANCELADA", { contados: 0 })).toContain('data-tono="atencion"');
  });
  it("una fila con fecha inválida no se dibuja ni rompe los demás", () => {
    const rota: IntentoDetalle = { status: 500, error: "HTTP 500", creado_en: "no-es-fecha" };
    const { nodos } = calcularHilo({ intentos: [rota, falla(1)], creadoEn: CREADA, estado: "RENDIDA" });
    expect(nodos).toHaveLength(1);
  });
});
