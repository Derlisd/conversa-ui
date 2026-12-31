"use server";

import { revalidatePath } from "next/cache";
import type { Conectado, FallaAlta, NumeroEncontrado } from "@/lib/alta-whatsapp-propia";
import { apiFetch } from "@/lib/api";
import { fallaDeAlta } from "@/lib/falla-de-alta-whatsapp";
import { exigirPersona } from "@/lib/persona-del-panel";

/**
 * Conectar el número con la app de Meta de la propia empresa. El identificador de acceso y la clave secreta van del navegador a la API y no
 * vuelven nunca, ni en un error; nada se loguea. La empresa la pone la sesión.
 */
type Claves = { access_token: string; app_secret: string };

const limpio = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max + 1) : "");
const ID = /^\d{1,30}$/;

function leerClaves(c: Claves): Claves | FallaAlta {
  const access_token = limpio(c?.access_token, 4096);
  const app_secret = limpio(c?.app_secret, 256);
  if (!access_token || access_token.length > 4096) return { error: "Pegá el identificador de acceso.", paso: "acceso" };
  if (!app_secret || app_secret.length > 256) return { error: "Pegá la clave secreta de la aplicación.", paso: "clave" };
  return { access_token, app_secret };
}

export async function buscarNumerosAction(persona: string, datos: Claves & { waba_id?: string }): Promise<{ numeros: NumeroEncontrado[] } | FallaAlta> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const claves = leerClaves(datos);
  if ("error" in claves) return claves;
  const cuenta = limpio(datos.waba_id, 30);
  if (cuenta && !ID.test(cuenta)) return { error: "El identificador de la cuenta tiene solo números.", pide: "cuenta" };
  try {
    const r = await apiFetch<{ numeros: NumeroEncontrado[] }>("/mi-empresa/canales/whatsapp/numeros", { method: "POST", body: JSON.stringify({ ...claves, ...(cuenta ? { waba_id: cuenta } : {}) }) });
    return { numeros: Array.isArray(r?.numeros) ? r.numeros : [] };
  } catch (error) {
    return fallaDeAlta(error);
  }
}

export async function conectarNumeroAction(persona: string, datos: Claves & { waba_id: string; phone_number_id: string; pin?: string }): Promise<{ conectado: Conectado } | FallaAlta> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const claves = leerClaves(datos);
  if ("error" in claves) return claves;
  if (!ID.test(datos.waba_id) || !ID.test(datos.phone_number_id)) return { error: "Elegí el número de la lista." };
  const pin = limpio(datos.pin, 6);
  if (pin && !/^\d{6}$/.test(pin)) return { error: "El PIN son 6 números.", pide: "pin" };
  try {
    const r = await apiFetch<Conectado>("/mi-empresa/canales/whatsapp", {
      method: "POST",
      body: JSON.stringify({ ...claves, waba_id: datos.waba_id, phone_number_id: datos.phone_number_id, ...(pin ? { pin } : {}) }),
    });
    revalidatePath("/canales");
    // Campo por campo: lo que la API agregue por su cuenta no pasa al navegador.
    return {
      conectado: {
        telefono: r.telefono,
        nombre_verificado: r.nombre_verificado ?? null,
        avisos: Array.isArray(r.avisos) ? r.avisos : [],
        avisos_listos: r.avisos_listos === true,
        configurar: r.configurar ? { url: r.configurar.url ?? null, token: r.configurar.token } : null,
      },
    };
  } catch (error) {
    return fallaDeAlta(error);
  }
}
