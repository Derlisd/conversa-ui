import { createServer, type Server } from "node:http";
import type { Guia, GuiaDeVenta } from "../lib/guia-venta.ts";

/** Una API de mentira de la guía de venta (`/panel/bot/guia`), con el contrato de conversa. No llama a nada externo. */
const g = (clave: string, nombre: string, extra: Partial<Guia> = {}): Guia => ({ clave, nombre, cantidad: 12, preguntas: [], priorizar: "RELEVANCIA", consejo: null, activa: false, origen: null, sugerida: null, actualizada_en: null, ...extra });

export const guiaInicial = (): GuiaDeVenta => ({
  activa: false,
  estado: "LISTA",
  ajustes: { max_opciones: 3, preguntar_antes: true, max_preguntas: 2 },
  general: g("general", "General", { cantidad: null, activa: true, origen: "PERSONA", preguntas: ["¿Para quién es?", "¿Cuánto querés gastar, más o menos?"] }),
  categorias: [
    g("1", "Calzado deportivo y de vestir", { activa: true, origen: "PERSONA", preguntas: ["¿Para qué lo vas a usar?"], priorizar: "MAS_VENDIDO", consejo: "Preguntá el talle antes de reservar." }),
    g("2", "Electrónica"),
    g("3", "Juguetes", { sugerida: { preguntas: ["¿Qué edad tiene?"], consejo: "Recomendá según la edad." } }),
    g("4", "Hogar", { origen: "IA", preguntas: ["¿Para qué ambiente es?"] }),
  ],
});

export function levantarApiGuiaFalsa(estado: { actual: GuiaDeVenta }, puerto: number): Promise<Server> {
  const server = createServer((req, res) => {
    void (async () => {
      const e = estado.actual;
      const ruta = new URL(req.url ?? "/", "http://x").pathname.replace(/^\/api\/v1\/panel\/bot\/guia/, "");
      const responder = (status: number, cuerpo: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(cuerpo));
      };
      const trozos: Buffer[] = [];
      for await (const t of req) trozos.push(t as Buffer);
      const cuerpo = trozos.length ? (JSON.parse(Buffer.concat(trozos).toString("utf8")) as Record<string, unknown>) : {};
      if (req.method === "GET" && ruta === "") return responder(200, e);
      if (req.method === "PATCH" && ruta === "") {
        Object.assign(e, cuerpo);
        return responder(200, e);
      }
      const [, clave, resto] = ruta.split("/");
      const guia = [e.general, ...e.categorias].find((x) => x.clave === clave);
      if (!guia) return responder(404, {});
      if (req.method === "PATCH") Object.assign(guia, cuerpo, "preguntas" in cuerpo ? { origen: "PERSONA" } : {});
      if (req.method === "POST" && resto === "aceptar") Object.assign(guia, guia.sugerida, { sugerida: null, activa: true, origen: "IA" });
      if (req.method === "DELETE") guia.sugerida = null;
      return responder(200, guia);
    })();
  });
  return new Promise((ok) => server.listen(puerto, "127.0.0.1", () => ok(server)));
}
