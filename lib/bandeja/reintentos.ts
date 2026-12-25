/**
 * «Reintentar» un mensaje que falló. Cada uno se reintenta una sola vez (la API devuelve siempre el mismo reemplazo); la clave es de
 * cada pedido y sirve para comprobarlo. Vive fuera de los componentes, como los envíos: sigue aunque se cambie de conversación.
 */
import { pedir } from "./cliente";
import { anotarDuda, comprobar, esIncierto, noLoConoce, soltarDuda, type Comprobado, type Duda } from "./dudas";
import { contar, seMira } from "./envio";
import { ErrorBandeja, mensajeDeError } from "./errores";
import { cambiarEntrada, leerEntrada, nuevaClave } from "./redactor";
import type { MensajeEnviado } from "./tipos";

export type Reintento = {
  clave: string;
  fase: "enviando" | "incierto" | "fallo" | "hecho";
  /** Lo que hay que decir al lado del mensaje. */
  texto?: string;
  /** No tiene sentido volver a probar. */
  cerrado?: boolean;
  /** Se puede volver a probar aunque siga en duda: la API no repite un reintento. */
  repetible?: boolean;
};

type Datos = { llave: string; conversacionId: string; nombre: string | null; yo: string; mensajeId: string; onEnviado(m: MensajeEnviado | null): void };

const EN_DUDA = "No sabemos si salió. Lo estamos comprobando.";
const NO_SALIO = "No salió. Podés volver a intentarlo.";

const poner = (d: Datos, r: Reintento) => cambiarEntrada(d.llave, { reintentos: { ...leerEntrada(d.llave).reintentos, [d.mensajeId]: r } });

function fallar(d: Datos, r: Omit<Reintento, "fase">) {
  soltarDuda(r.clave);
  poner(d, { ...r, fase: "fallo" });
  if (!seMira(d.llave)) cambiarEntrada(d.llave, { falloEnHilo: { nombre: d.nombre } });
}

function terminar(d: Datos, clave: string, m: Comprobado, recien: boolean) {
  soltarDuda(clave);
  poner(d, { clave, fase: "hecho" });
  const mensaje = { ...m, estado: m.estado ?? "ENCOLADO" };
  contar(d.llave, { tipo: "reintento", de: d.mensajeId, mensaje, recien });
  if (mensaje.estado === "FALLIDO" && !seMira(d.llave)) cambiarEntrada(d.llave, { falloEnHilo: { nombre: d.nombre } });
  d.onEnviado(mensaje);
}

const dudaDe = (d: Datos, clave: string): Duda => ({ conversacionId: d.conversacionId, clave, clase: "reintento", mensajeId: d.mensajeId });

export function dejarReintentoEnDuda(d: Datos, clave: string): void {
  poner(d, { clave, fase: "incierto", texto: EN_DUDA });
  comprobar(dudaDe(d, clave), {
    onListo: (m) => (m ? terminar(d, clave, m, false) : fallar(d, { clave, texto: NO_SALIO })),
    onSigue: (e) => poner(d, { clave, fase: "incierto", texto: e instanceof ErrorBandeja && e.status === 401 ? `No sabemos si salió. ${mensajeDeError(e)}` : EN_DUDA, repetible: noLoConoce(e) }),
  });
}

export async function reintentarMensaje(d: Datos): Promise<void> {
  const previo = leerEntrada(d.llave).reintentos?.[d.mensajeId];
  if (previo?.fase === "enviando" || (previo?.fase === "incierto" && !previo.repetible)) return;
  if (previo) soltarDuda(previo.clave);
  const clave = nuevaClave();
  poner(d, { clave, fase: "enviando" });
  anotarDuda(dudaDe(d, clave));
  // Si se salió de la bandeja, ya no es de esta pantalla.
  const sigue = () => leerEntrada(d.llave).reintentos?.[d.mensajeId]?.clave === clave;
  let m: MensajeEnviado;
  try {
    m = await pedir<MensajeEnviado>(`mensajes/${d.mensajeId}/reintentar`, { metodo: "POST", signal: AbortSignal.timeout(45_000), cuerpo: { clave_cliente: clave } });
  } catch (error) {
    if (!sigue()) return;
    if (esIncierto(error)) dejarReintentoEnDuda(d, clave);
    else {
      const { codigo } = error as ErrorBandeja;
      fallar(d, { clave, texto: codigo === "CLAVE_ANULADA" ? NO_SALIO : mensajeDeError(error), cerrado: codigo === "MENSAJE_NO_REINTENTABLE" });
    }
    contar(d.llave, { tipo: "reintento", de: d.mensajeId, mensaje: null, recien: true });
    return;
  }
  if (!sigue()) return;
  terminar(d, clave, m, true);
}
