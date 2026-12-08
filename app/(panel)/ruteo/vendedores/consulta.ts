import { leerConsulta as leer, type ConfigListado, type Consulta } from "@/lib/listado";

export const ESTADOS_VENDEDOR = ["vinculados", "sin_vincular", "sugeridos", "rotos"] as const;
export const ETIQUETA_ESTADO_FILTRO: Record<(typeof ESTADOS_VENDEDOR)[number], string> = {
  vinculados: "Vinculados",
  sin_vincular: "Sin vincular",
  sugeridos: "Con sugerencia",
  rotos: "Con el vínculo roto",
};

/** La búsqueda es por vendedor; el filtro `estado` va tal cual a la API (`todos` = sin filtro). */
export const CONFIG_VENDEDORES: ConfigListado = { filtros: { estado: ESTADOS_VENDEDOR } };
export const RUTA_VENDEDORES = "/ruteo/vendedores";

export const leerConsultaVendedores = (params: Record<string, string | string[] | undefined>): Consulta => leer(params, CONFIG_VENDEDORES);
