import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { errorDeEquipo } from "@/app/(panel)/equipo/errores";
import { apiFetch, ErrorApi } from "@/lib/api";
import { RUTA_DEL_PANEL } from "@/lib/panel";
import { leerSesion } from "@/lib/sesion";
import { personaDe } from "./persona-servidor";
import type { TarjetaPanel } from "./tipos";

/** Los ajustes de la bandeja (`/bandeja/...` de la API, solo ADMIN). Los componentes de cliente importan solo los tipos. */

export interface ConfigBandeja {
  modo: "CHATWOOT" | "CONECTA";
  visibilidad_agente: "PROPIAS" | "EQUIPO" | "TODAS";
  agente_puede_tomar: boolean;
  agente_puede_reasignar: boolean;
  agente_puede_devolver: boolean;
  resultado_obligatorio: boolean;
  tarjetas: { clave: TarjetaPanel; activa: boolean }[];
  ia_activa: boolean;
  /** `false`: pasarla a `CONECTA` lo hace Novasis. Una API anterior no lo manda, y ahí puede el ADMIN. */
  puede_habilitar_conecta?: boolean;
}

const ESTADOS_IA = ["DISPONIBLE", "SIN_TECHO", "FUERA_DEL_PLAN", "CLAVE_RECHAZADA", "NO_CONFIGURADA", "APAGADA_EN_SERVIDOR"] as const;
export type EstadoIa = (typeof ESTADOS_IA)[number];

/** Lee `/bandeja/<ruta>`. 403 → `/sin-acceso`; 401 (empresa suspendida o sesión sin membresía) → `/mi-empresa`. */
export async function leerBandeja<T>(ruta: string): Promise<T> {
  try {
    return await apiFetch<T>(`/bandeja/${ruta}`);
  } catch (error) {
    if (error instanceof ErrorApi) {
      if (error.status === 403) redirect("/sin-acceso");
      if (error.status === 401) redirect(RUTA_DEL_PANEL);
    }
    throw error;
  }
}

/**
 * La puerta de las pantallas de ajustes, que son del ADMIN: `GET ajustes` contesta 403 a cualquier otro. La llaman el marco y CADA
 * página (el marco no se vuelve a ejecutar al navegar entre pestañas), antes de leer nada: los catálogos sí se los deja leer un AGENTE.
 */
export const exigirAdmin = cache(() => leerBandeja<ConfigBandeja>("ajustes"));

/** `sinTope`: nada frena el gasto de IA del mes. La API no dice cuánto es el tope. */
export type IaDeLaEmpresa = { estado: EstadoIa | null; sinTope: boolean };

/** Son avisos: si la API no los tiene o falla, la pantalla sigue sin ellos. */
export async function leerEstadoIa(): Promise<IaDeLaEmpresa | null> {
  try {
    const r = await apiFetch<{ estado?: string; sin_tope?: boolean }>("/bandeja/ajustes/ia");
    return { estado: ESTADOS_IA.find((e) => e === r?.estado) ?? null, sinTope: r?.sin_tope === true };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

export type Resultado<T> = { ok: true; datos: T } | { ok: false; error: string; recargar?: boolean };

const OTRA_PERSONA = "En este navegador se entró con otra empresa u otra persona después de abrir esta pantalla. No guardamos nada. Recargá la página para seguir.";

/**
 * `persona`: para quién se dibujó la pantalla desde la que se guarda (`PantallaDeLaPersona`). Si la sesión ya es de otra empresa o de
 * otra persona no se guarda. `null` si puede seguir. Lo que dice el navegador solo sirve para rechazar: la empresa sale de la sesión.
 */
export async function exigirPersona(persona: string): Promise<{ error: string; recargar: true } | null> {
  const sesion = await leerSesion();
  if (!sesion) redirect("/entrar");
  return persona === personaDe(sesion) ? null : { error: OTRA_PERSONA, recargar: true };
}

/** El paso común de las acciones: de quién es la pantalla, una llamada a `/bandeja/<ruta>` y el rechazo de la API dicho con su texto. */
export async function llamarBandeja<T = unknown>(persona: string, metodo: "POST" | "PATCH" | "DELETE", ruta: string, cuerpo: unknown, fallo: string): Promise<Resultado<T>> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return { ok: false, ...rechazo };
  try {
    const datos = await apiFetch<T>(`/bandeja/${ruta}`, { method: metodo, ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }) });
    return { ok: true, datos };
  } catch (error) {
    return { ok: false, error: errorDeEquipo(error, fallo).error ?? fallo };
  }
}
