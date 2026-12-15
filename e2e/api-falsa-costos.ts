import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

/**
 * Una API de costos de mentira, para probar la pantalla en el navegador cuando no hay una API real a mano (o para fijar un
 * estado que la real no da a pedido: sin saldo, sin permiso de extra, un 403). Sirve SOLO `/api/v1/panel/costos…` con la forma de
 * `VistaEmpresaService` y `ClavesIaService` (conversa). No llama a nada externo. El estado es un objeto que el spec cambia.
 */
export type EstadoFalso = {
  resumen: unknown;
  topes: unknown;
  clave: unknown | "apagada";
  conversaciones: { conversacion_id: string; contacto: { nombre: string | null; telefono: string | null }; canal: string; ultima: string; respuestas: number; mensajes: number; incluidas: number; extra: number; totales: unknown[] }[];
  respuestas: unknown[];
  /** Avisos de gasto vigentes de la empresa (`GET /panel/costos/avisos`). */
  avisos: unknown[];
  /** Fuerza este status en toda la API (403, 401…). */
  forzar: number | null;
  /** Fuerza una respuesta de error para una escritura. */
  errorPut: { status: number; cuerpo: unknown } | null;
  errorClave: { status: number; cuerpo: unknown } | null;
  /** Lo que recibió cada escritura (para afirmar que la clave no se repite). */
  escrituras: { ruta: string; metodo: string; cuerpo: unknown }[];
  consultas: string[];
};

const usd = (importe: string | null, sin_dato = 0) => ({ importe, moneda: "USD", sin_dato });

export function estadoLleno(): EstadoFalso {
  const nombres = ["Ana Pérez", "Beto Gómez", "Carla Díaz", "Diego Ruiz", "Elena Vera", "Fabio Rojas", "Gina Paz", "Hugo Sosa"];
  const conversaciones = Array.from({ length: 45 }, (_, i) => ({
    conversacion_id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    contacto: { nombre: i % 9 === 8 ? null : `${nombres[i % nombres.length]} ${i + 1}`, telefono: `+59598100${String(1000 + i)}` },
    canal: "WhatsApp principal",
    ultima: new Date(Date.UTC(2026, 11, 14 - (i % 12), 15, 0)).toISOString(),
    respuestas: 20 - (i % 17),
    mensajes: 25 - (i % 19),
    incluidas: i % 5 === 0 ? 0 : 10,
    extra: i % 5 === 0 ? 4 : 0,
    totales: i % 5 === 0 ? [usd("0.4")] : i % 7 === 0 ? [usd(null, 2)] : [],
  }));
  return {
    resumen: {
      mes: "2026-12",
      desde_cuando: "2026-10-03T14:00:00.000Z",
      plan: { incluidas: 1000, usadas: 862, extra_usadas: 38, tope_extra: 100, precio_extra: { importe: "0.10", moneda: "USD", sin_dato: 0 } },
      a_pagar: [
        { a: "NOVASIS", totales: [usd("3.80")] },
        { a: "META", totales: [usd("1.2", 3), { importe: "45000", moneda: "PYG", sin_dato: 0 }] },
        { a: "PROVEEDOR_IA", totales: [usd(null, 12)] },
      ],
      sin_conversacion: [usd("0.75")],
      por_habilidad: [
        { habilidad: "atencion", respuestas: 640, mensajes: 700, totales: [], incluido: true, habilidad_deducida: false, estimado: false },
        { habilidad: "seguimiento", respuestas: 120, mensajes: 120, totales: [usd("1.2", 3)], incluido: true, habilidad_deducida: true, estimado: true },
        { habilidad: "fotos", respuestas: 100, mensajes: 160, totales: [usd("0")], incluido: false, habilidad_deducida: false, estimado: false },
        { habilidad: "copiloto", respuestas: 40, mensajes: 40, totales: [usd(null, 12)], incluido: false, habilidad_deducida: false, estimado: false },
      ],
      gratis_meta: [{ canal_id: "c1", identificador: "+595 981 000 111", usados: 640, incluidos: 1000, zona_supuesta: true }],
      avisos: [{ tipo: "RESPUESTAS_INCLUIDAS", umbral: 80, desde: "2026-12-10T12:00:00.000Z" }],
    },
    topes: { al_agotar: "EXTRA", tope_extra_empresa: 80, tope_clave_propia_usd: "25.0000", puede_extra: true, tope_extra_maximo: 100 },
    clave: { usa_clave_propia: true, terminada_en: "a1b2", estado: "ACTIVA", motivo: null, probada_en: "2026-12-12T13:00:00.000Z" },
    conversaciones,
    respuestas: [
      { turno_id: "t1", mensaje_id: null, fecha: "2026-12-14T15:00:00.000Z", habilidad: "atencion", mensajes: 1, fotos: 0, totales: [], incluido: true, habilidad_deducida: false, estimado: false },
      { turno_id: "t2", mensaje_id: null, fecha: "2026-12-14T15:05:00.000Z", habilidad: "fotos", mensajes: 1, fotos: 3, totales: [usd("0.1")], incluido: false, habilidad_deducida: false, estimado: false },
      { turno_id: null, mensaje_id: "m3", fecha: "2026-12-13T09:00:00.000Z", habilidad: "seguimiento", mensajes: 1, fotos: 0, totales: [usd(null, 1)], incluido: false, habilidad_deducida: true, estimado: false },
    ],
    avisos: [
      { tipo: "CUPO", umbral: 80, desde: "2026-12-10T12:00:00.000Z", visto: false },
      { tipo: "CLAVE_PROPIA", umbral: 100, desde: "2026-12-11T12:00:00.000Z", visto: false },
    ],
    forzar: null,
    errorPut: null,
    errorClave: null,
    escrituras: [],
    consultas: [],
  };
}

export function estadoVacio(): EstadoFalso {
  const e = estadoLleno();
  e.resumen = { mes: "2026-12", desde_cuando: "2026-11-20T12:00:00.000Z", plan: { incluidas: 1000, usadas: 0, extra_usadas: 0, tope_extra: null, precio_extra: null }, a_pagar: [], sin_conversacion: [], por_habilidad: [], gratis_meta: [], avisos: [] };
  e.conversaciones = [];
  e.avisos = [];
  e.topes = { al_agotar: "DERIVAR", tope_extra_empresa: null, tope_clave_propia_usd: null, puede_extra: false, tope_extra_maximo: null };
  e.clave = { usa_clave_propia: false, terminada_en: null, estado: null, motivo: null, probada_en: null };
  return e;
}

const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

async function cuerpoDe(req: IncomingMessage): Promise<unknown> {
  const trozos: Buffer[] = [];
  for await (const t of req) trozos.push(t as Buffer);
  const txt = Buffer.concat(trozos).toString("utf8");
  return txt ? JSON.parse(txt) : undefined;
}

export function levantarApiFalsa(estado: { actual: EstadoFalso }, puerto: number): Promise<Server> {
  const responder = (res: ServerResponse, status: number, cuerpo: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(cuerpo === undefined ? "" : JSON.stringify(cuerpo));
  };
  const server = createServer((req, res) => {
    void (async () => {
      const e = estado.actual;
      const url = new URL(req.url ?? "/", "http://x");
      const ruta = url.pathname.replace(/^\/api\/v1/, "");
      e.consultas.push(`${req.method} ${ruta}${url.search}`);
      if (e.forzar) return responder(res, e.forzar, { statusCode: e.forzar, message: e.forzar === 403 ? "Rol insuficiente para este endpoint." : "no" });
      if (req.method === "GET" && ruta === "/panel/costos/resumen") return responder(res, 200, e.resumen);
      if (req.method === "GET" && ruta === "/panel/costos/avisos") return responder(res, 200, { avisos: e.avisos });
      if (req.method === "GET" && ruta === "/panel/costos/topes") return responder(res, 200, e.topes);
      if (req.method === "GET" && ruta === "/panel/costos/clave-ia") return e.clave === "apagada" ? responder(res, 404, { statusCode: 404, message: "Not Found" }) : responder(res, 200, e.clave);
      if (req.method === "GET" && ruta === "/panel/costos/conversaciones") {
        const q = normalizar(url.searchParams.get("q") ?? "");
        const pagina = Number(url.searchParams.get("pagina") ?? 1);
        const tamanio = Number(url.searchParams.get("tamanio") ?? 20);
        const filtradas = e.conversaciones.filter((c) => !q || normalizar(`${c.contacto.nombre ?? ""} ${c.contacto.telefono ?? ""}`).includes(q));
        return responder(res, 200, { items: filtradas.slice((pagina - 1) * tamanio, pagina * tamanio), total: filtradas.length, pagina, tamanio });
      }
      const m = /^\/panel\/costos\/conversaciones\/([^/]+)\/respuestas$/.exec(ruta);
      if (req.method === "GET" && m) {
        if (m[1] === "00000000-0000-4000-8000-ffffffffffff") return responder(res, 404, { statusCode: 404, message: "Not Found" });
        return responder(res, 200, { items: e.respuestas, total: e.respuestas.length, pagina: 1, tamanio: 50 });
      }
      if (req.method === "PUT" && ruta === "/panel/costos/topes") {
        const cuerpo = await cuerpoDe(req);
        e.escrituras.push({ ruta, metodo: "PUT", cuerpo });
        if (e.errorPut) return responder(res, e.errorPut.status, e.errorPut.cuerpo);
        e.topes = { ...(e.topes as object), ...(cuerpo as object) };
        return responder(res, 200, e.topes);
      }
      if (req.method === "POST" && ruta === "/panel/costos/clave-ia/probar") return responder(res, 200, e.clave);
      if (ruta === "/panel/costos/clave-ia" && (req.method === "PUT" || req.method === "DELETE")) {
        const cuerpo = req.method === "PUT" ? await cuerpoDe(req) : undefined;
        e.escrituras.push({ ruta, metodo: req.method, cuerpo });
        if (e.errorClave) return responder(res, e.errorClave.status, e.errorClave.cuerpo);
        if (req.method === "DELETE") {
          e.clave = { usa_clave_propia: false, terminada_en: null, estado: null, motivo: null, probada_en: null };
          return responder(res, 200, { ...(e.clave as object), aviso: "Clave borrada." });
        }
        const clave = (cuerpo as { clave: string }).clave;
        e.clave = { usa_clave_propia: true, terminada_en: clave.slice(-4), estado: "ACTIVA", motivo: null, probada_en: new Date().toISOString() };
        return responder(res, 200, e.clave);
      }
      return responder(res, 404, { statusCode: 404, message: "Not Found" });
    })().catch(() => responder(res, 500, { message: "falla de la API falsa" }));
  });
  return new Promise((ok) => server.listen(puerto, "127.0.0.1", () => ok(server)));
}
