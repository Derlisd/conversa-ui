import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

/**
 * La API del holding de mentira (`/api/v1/operador/costos…`, `/operador/tarifas…`, condiciones y cuenta de Meta) con las formas reales de
 * `VistaHoldingService` (conversa). Sirve para ver las pantallas de la consola sin una API real y para fijar estados que la real no da a
 * pedido (un 409, una sesión que no es de operador). No llama a nada externo. El estado es un objeto que el spec cambia.
 */
const usd = (importe: string | null, sin_dato = 0) => ({ importe, moneda: "USD", sin_dato });
const EMPRESA = "11111111-1111-4111-8111-111111111111";
export const CANAL_META = "44444444-4444-4444-8444-444444444444";
export const ID_EMPRESA = EMPRESA;

type Fila = ReturnType<typeof fila>;
function fila(i: number) {
  const nombres = ["Acme", "Beta Foods", "Cobre SA", "Delta Motors", "Eco Tienda", "Fénix", "Gamma", "Huerta"];
  return {
    tenant_id: i === 0 ? EMPRESA : `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    nombre: `${nombres[i % nombres.length]} ${i + 1}`,
    costo: i % 4 === 0 ? [usd("3.80")] : i % 4 === 1 ? [usd("1.20", 3)] : i % 4 === 2 ? [usd(null, 6)] : [],
    venta: i % 3 === 0 ? [usd("4.00"), { importe: "45000", moneda: "PYG", sin_dato: 0 }] : [],
    margen: i % 4 === 0 ? usd("0.20") : null,
    clave_propia: i % 5 === 0,
    clave_estado: i % 10 === 0 ? ("RECHAZADA" as const) : i % 5 === 0 ? ("ACTIVA" as const) : null,
    usadas: 100 + i * 20,
    incluidas: i % 6 === 5 ? null : 1000,
    extra_usadas: i % 7 === 0 ? 12 : 0,
    alerta: i % 9 === 0 ? (100 as const) : i % 5 === 1 ? (80 as const) : null,
    sin_dato: i % 4 === 1 ? 3 : i % 4 === 2 ? 6 : 0,
    estimados: i % 8 === 0 ? 2 : 0,
  };
}

export type EstadoOperador = {
  filas: Fila[];
  detalle: unknown;
  /** Avisos de gasto vigentes: de la lista de empresas y de la empresa del detalle. */
  avisosHolding: { tenant_id: string; nombre: string; avisos: unknown[] }[];
  avisosEmpresa: unknown[];
  condiciones: Record<string, unknown>;
  tarifas: Record<string, unknown>[];
  faltantes: Record<string, unknown>[];
  /** Fuerza este status en TODO `/operador/*` (404 = la sesión no es de operador). */
  forzar: number | null;
  errorCondiciones: { status: number; cuerpo: unknown } | null;
  errorTarifa: { status: number; cuerpo: unknown } | null;
  completados: number;
  csv: string;
  /** Lo guardado de la cuenta de Meta del canal (la API real lo devuelve en la lista de canales). */
  cuentaMeta: { zona_horaria: string | null; moneda: string | null };
  escrituras: { ruta: string; metodo: string; cuerpo: unknown }[];
  consultas: string[];
};

export function estadoOperador(): EstadoOperador {
  const guardadas = {
    origen: "MANUAL", control: "REGISTROS", cupo_respuestas: 1000, precio_extra: "0.1000", moneda_extra: "USD", permite_extra: true, tope_extra_holding: 100, funciones: [],
    si_clave_falla: "DERIVAR", al_agotar: "DERIVAR", tope_extra_empresa: null, tope_clave_propia_usd: null, techo_inferencia_usd: "25.0000", erp_contratado: true, erp_verificado_en: "2026-12-14T10:00:00.000Z",
  };
  return {
    filas: Array.from({ length: 45 }, (_, i) => fila(i)),
    avisosHolding: [{ tenant_id: EMPRESA, nombre: "Acme 1", avisos: [
      { tipo: "CUPO", umbral: 100, desde: "2026-12-12T12:00:00.000Z", visto: false },
      { tipo: "TECHO_INTERNO", umbral: 80, desde: "2026-12-13T12:00:00.000Z", visto: false },
    ] }],
    avisosEmpresa: [
      { tipo: "CUPO", umbral: 100, desde: "2026-12-12T12:00:00.000Z", visto: false },
      { tipo: "TECHO_INTERNO", umbral: 80, desde: "2026-12-13T12:00:00.000Z", visto: false },
      { tipo: "SIN_DATO", umbral: 100, desde: "2026-12-13T12:00:00.000Z", visto: false },
    ],
    detalle: {
      mes: "2026-12", tenant_id: EMPRESA, nombre: "Acme 1",
      costo: [usd("3.80", 2)], venta: [usd("4.00"), { importe: "45000", moneda: "PYG", sin_dato: 0 }], margen: null,
      por_pagador: [
        { pagador: "PLAN", respuestas: 640, costo: [usd("2.60", 2)], venta: [] },
        { pagador: "EXCEDENTE", respuestas: 38, costo: [usd("1.20")], venta: [usd("4.00")] },
        { pagador: "CLAVE_PROPIA", respuestas: 90, costo: [usd(null, 90)], venta: [] },
        { pagador: "META_DIRECTO", respuestas: 0, costo: [usd("0.75")], venta: [] },
      ],
      por_categoria: [
        { categoria: "IA_BOT", pagador: "PLAN", eventos: 640, cantidad: "640", costo: [usd("2.10", 2)], estimados: 0, habilidad_deducida: false },
        { categoria: "IA_RESUMEN", pagador: "PLAN", eventos: 40, cantidad: "40", costo: [usd("0.50")], estimados: 0, habilidad_deducida: true },
        { categoria: "META_MARKETING", pagador: "META_DIRECTO", eventos: 12, cantidad: "12", costo: [usd("0.75")], estimados: 5, habilidad_deducida: false },
        { categoria: "SMS", pagador: "PLAN", eventos: 20, cantidad: "20", costo: [usd(null, 20)], estimados: 0, habilidad_deducida: false },
      ],
      por_modelo: [
        { modelo: "openai/gpt-4o-mini", pagador: "PLAN", llamadas: 680, tokens_entrada: 1_200_000, tokens_salida: 310_000, costo: [usd("2.60", 2)] },
        { modelo: null, pagador: "CLAVE_PROPIA", llamadas: 90, tokens_entrada: 0, tokens_salida: 0, costo: [usd(null, 90)] },
      ],
      estimados: 5,
    },
    condiciones: {
      guardadas,
      efectivas: { control: "REGISTROS", extra_habilitado: true, tope_extra: 100, contratado: true, erp_desactualizado: false },
      erp: { estado: "OK", plan: { contratado: true, cupo_respuestas: 800, precio_extra: "0.2000", moneda: "USD", permite_extra: true, tope_extra: 50, funciones: null } },
      libro_habilitado: true,
      clave_propia: { guardada: false, estado: null, motivo: null },
    },
    tarifas: Array.from({ length: 23 }, (_, i) => ({
      id: `55555555-5555-4555-8555-${String(i + 1).padStart(12, "0")}`, tipo: i % 3 === 0 ? "IA" : i % 3 === 1 ? "META" : "CAMBIO", clave: i % 3 === 0 ? "openai/gpt-4o-mini" : i % 3 === 1 ? "META_MARKETING" : "USD/PYG",
      mercado: i % 3 === 1 ? "Paraguay" : null, prefijos: i % 3 === 1 ? ["595"] : [], precio_entrada: i % 3 === 2 ? "7500" : "0.0350", precio_salida: i % 3 === 0 ? "0.6000" : null, unidad: "MENSAJE",
      gratis_por_mes: i % 3 === 1 ? 1000 : null, moneda: i % 3 === 2 ? "PYG" : "USD", vigente_desde: new Date(Date.UTC(2026, 10, 28 - i)).toISOString(), creada_en: "2026-11-01T00:00:00.000Z",
      anulada_en: i === 5 ? "2026-12-01T00:00:00.000Z" : null, nota: null,
    })),
    faltantes: [
      { tipo: "META", clave: "META_MARKETING", moneda: "USD", prefijo: "595", eventos: 40, empresas: 3, tiene_tarifa: true },
      { tipo: "META", clave: "META_UTILITY", moneda: "USD", prefijo: "54", eventos: 12, empresas: 1, tiene_tarifa: false },
      { tipo: "IA", clave: "anthropic/claude-x", moneda: "USD", prefijo: null, eventos: 9, empresas: 2, tiene_tarifa: false },
    ],
    forzar: null,
    errorCondiciones: null,
    errorTarifa: null,
    completados: 7,
    csv: "﻿Mes;Empresa;Id de la empresa;Período;Quién paga;Categoría;Moneda;Eventos;Sin dato;Costo;Venta;Estimados;Habilidad deducida\r\n2026-11;Acme 1;x;2026-11;PLAN;IA_BOT;USD;640;0;2,6;;0;no\r\n",
    cuentaMeta: { zona_horaria: "America/Asuncion", moneda: null },
    escrituras: [],
    consultas: [],
  };
}

const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
async function cuerpoDe(req: IncomingMessage): Promise<unknown> {
  const t: Buffer[] = [];
  for await (const x of req) t.push(x as Buffer);
  const txt = Buffer.concat(t).toString("utf8");
  return txt ? JSON.parse(txt) : undefined;
}

export function levantarApiOperador(estado: { actual: EstadoOperador }, puerto: number): Promise<Server> {
  const responder = (res: ServerResponse, status: number, cuerpo: unknown, tipo = "application/json") => {
    res.writeHead(status, { "content-type": tipo });
    res.end(cuerpo === undefined ? "" : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo));
  };
  const server = createServer((req, res) => {
    void (async () => {
      const e = estado.actual;
      const url = new URL(req.url ?? "/", "http://x");
      const ruta = url.pathname.replace(/^\/api\/v1/, "");
      const q = url.searchParams;
      e.consultas.push(`${req.method} ${ruta}${url.search}`);
      if (e.forzar) return responder(res, e.forzar, { statusCode: e.forzar, message: "Not Found" });
      let m0: RegExpExecArray | null;
      const pagina = (items: unknown[]) => {
        const p = Math.max(1, Number(q.get("pagina") ?? 1));
        const t = Number(q.get("tamanio") ?? 20);
        return { items: items.slice((p - 1) * t, p * t), total: items.length, pagina: p, tamanio: t };
      };

      if (req.method === "GET" && ruta === "/operador/costos") {
        const bus = normalizar(q.get("q") ?? "");
        let f = e.filas.filter((x) => !bus || normalizar(x.nombre).includes(bus));
        if (q.get("clave_propia")) f = f.filter((x) => x.clave_propia === (q.get("clave_propia") === "true"));
        if (q.get("en_alerta")) f = f.filter((x) => (x.alerta !== null) === (q.get("en_alerta") === "true"));
        if (q.get("con_sin_dato")) f = f.filter((x) => (x.sin_dato > 0) === (q.get("con_sin_dato") === "true"));
        const orden = q.get("orden") ?? "nombre";
        const dir = q.get("dir") === "desc" ? -1 : 1;
        f = [...f].sort((a, b) => dir * (orden === "usadas" ? a.usadas - b.usadas : orden === "alerta" ? (a.alerta ?? 0) - (b.alerta ?? 0) : a.nombre.localeCompare(b.nombre)));
        return responder(res, 200, pagina(f));
      }
      if (req.method === "GET" && ruta === "/operador/costos/avisos") {
        const ids = (q.get("tenant_ids") ?? "").split(",");
        return responder(res, 200, { empresas: e.avisosHolding.filter((x) => ids.includes(x.tenant_id)) });
      }
      m0 = /^\/operador\/empresas\/([0-9a-f-]{36})\/costos\/avisos$/.exec(ruta);
      if (req.method === "GET" && m0) return m0[1] === EMPRESA ? responder(res, 200, { avisos: e.avisosEmpresa }) : responder(res, 404, { statusCode: 404, message: "Not Found" });
      if (req.method === "GET" && ruta === "/operador/costos/exportar.csv") {
        res.writeHead(200, { "content-type": "text/csv; charset=utf-8" });
        return res.end(e.csv);
      }
      if (req.method === "POST" && ruta === "/operador/costos/completar") {
        e.escrituras.push({ ruta, metodo: "POST", cuerpo: await cuerpoDe(req) });
        return responder(res, 200, { completados: e.completados });
      }
      let m = /^\/operador\/costos\/([0-9a-f-]{36})$/.exec(ruta);
      if (req.method === "GET" && m) return m[1] === EMPRESA ? responder(res, 200, { ...(e.detalle as object), mes: q.get("mes") ?? "2026-12" }) : responder(res, 404, { statusCode: 404, message: "Not Found" });
      m = /^\/operador\/empresas\/([0-9a-f-]{36})$/.exec(ruta);
      if (req.method === "GET" && m) {
        if (m[1] !== EMPRESA) return responder(res, 404, { statusCode: 404, message: "Not Found" });
        return responder(res, 200, { id: EMPRESA, nombre: "Acme 1", slug: "acme-1", ruc: "80012345-6", estado: "ACTIVO", creado_en: "2026-01-01T00:00:00.000Z", cantidad_canales: 1, cantidad_personas: 3, techo_mensual: null });
      }
      if (req.method === "GET" && /\/canales$/.test(ruta)) {
        return responder(res, 200, [{ id: CANAL_META, tipo: "WHATSAPP", proveedor: "META_CLOUD", identificador: "+595 981 000 111", identificador_externo: null, credencial_modo: "TENANT", creado_en: "2026-01-01T00:00:00.000Z", dado_de_baja: false, baja_motivo: null, baja_en: null, meta_zona_horaria: e.cuentaMeta.zona_horaria, meta_moneda: e.cuentaMeta.moneda }]);
      }
      if (/\/costos\/condiciones$/.test(ruta)) {
        if (req.method === "GET") return responder(res, 200, e.condiciones);
        if (req.method === "PUT") {
          const cuerpo = await cuerpoDe(req);
          e.escrituras.push({ ruta, metodo: "PUT", cuerpo });
          if (e.errorCondiciones) return responder(res, e.errorCondiciones.status, e.errorCondiciones.cuerpo);
          e.condiciones = { ...e.condiciones, guardadas: { ...(e.condiciones.guardadas as object), ...(cuerpo as object) } };
          return responder(res, 200, e.condiciones);
        }
      }
      if (req.method === "PATCH" && /^\/operador\/canales\/[^/]+\/cuenta-meta$/.test(ruta)) {
        const cuerpo = (await cuerpoDe(req)) as { zona_horaria?: string | null; moneda?: string | null; anterior?: { zona_horaria: string | null; moneda: string | null } };
        e.escrituras.push({ ruta, metodo: "PATCH", cuerpo });
        // Como la API real (`CuentaMetaDto`): los dos campos son obligatorios, `null` para borrar; si falta uno, 400.
        const errores = [
          ...(cuerpo.zona_horaria === null || typeof cuerpo.zona_horaria === "string" ? [] : ["zona_horaria must be a string"]),
          ...(cuerpo.moneda === null || (typeof cuerpo.moneda === "string" && /^[A-Z]{3}$/.test(cuerpo.moneda)) ? [] : ["moneda va en tres letras mayúsculas"]),
        ];
        if (errores.length) return responder(res, 400, { statusCode: 400, message: errores, error: "Bad Request" });
        // Como la API real: con la versión leída (`anterior`), si la cuenta cambió desde entonces, 409 y no se pisa.
        if (cuerpo.anterior && (cuerpo.anterior.zona_horaria !== e.cuentaMeta.zona_horaria || cuerpo.anterior.moneda !== e.cuentaMeta.moneda)) {
          return responder(res, 409, { statusCode: 409, message: "Otro operador cambió esta cuenta; recargá para ver los datos nuevos.", error: "Conflict" });
        }
        e.cuentaMeta.zona_horaria = cuerpo.zona_horaria ?? null;
        e.cuentaMeta.moneda = cuerpo.moneda ?? null;
        return responder(res, 200, { canal_id: CANAL_META });
      }
      if (req.method === "GET" && ruta === "/operador/tarifas/faltantes") {
        const bus = normalizar(q.get("q") ?? "");
        return responder(res, 200, pagina(e.faltantes.filter((x) => !bus || normalizar(String(x.clave)).includes(bus))));
      }
      if (req.method === "GET" && ruta === "/operador/tarifas") {
        const bus = normalizar(q.get("q") ?? "");
        let t = e.tarifas.filter((x) => !bus || normalizar(`${x.clave} ${x.mercado ?? ""}`).includes(bus));
        if (q.get("tipo")) t = t.filter((x) => x.tipo === q.get("tipo"));
        if (q.get("incluir_anuladas") !== "true") t = t.filter((x) => !x.anulada_en);
        return responder(res, 200, pagina(t));
      }
      if (req.method === "POST" && ruta === "/operador/tarifas") {
        const cuerpo = await cuerpoDe(req);
        e.escrituras.push({ ruta, metodo: "POST", cuerpo });
        if (e.errorTarifa) return responder(res, e.errorTarifa.status, e.errorTarifa.cuerpo);
        e.tarifas.unshift({ id: "55555555-5555-4555-8555-ffffffffffff", unidad: "MENSAJE", creada_en: new Date().toISOString(), anulada_en: null, nota: null, mercado: null, prefijos: [], precio_salida: null, gratis_por_mes: null, ...(cuerpo as object) });
        return responder(res, 201, e.tarifas[0]);
      }
      m = /^\/operador\/tarifas\/([^/]+)\/anular$/.exec(ruta);
      if (req.method === "POST" && m) {
        e.escrituras.push({ ruta, metodo: "POST", cuerpo: undefined });
        const t = e.tarifas.find((x) => x.id === m![1]);
        if (t) t.anulada_en = new Date().toISOString();
        return responder(res, 200, { anulada: true });
      }
      return responder(res, 404, { statusCode: 404, message: "Not Found" });
    })().catch(() => responder(res, 500, { message: "falla de la API falsa" }));
  });
  return new Promise((ok) => server.listen(puerto, "127.0.0.1", () => ok(server)));
}
