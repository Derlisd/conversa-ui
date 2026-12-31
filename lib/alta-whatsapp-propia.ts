/** Los pasos del asistente para conectar un número con la app de Meta de la propia empresa. */
export const PASOS = ["antes", "liberar", "negocio", "app", "numero", "publicar", "acceso", "clave", "conectar"] as const;
export type Paso = (typeof PASOS)[number];

export type NumeroEncontrado = { waba_id: string; phone_number_id: string; telefono: string; nombre: string | null; verificado: boolean; registrado: boolean };
export type Conectado = {
  telefono: string;
  nombre_verificado: string | null;
  avisos: string[];
  /** Meta ya nos avisa los mensajes: no hay nada más que cargar. */
  avisos_listos: boolean;
  configurar: { url: string | null; token: string } | null;
};
/** `paso` = dónde se arregla; `pide` = el dato que falta en esta misma pantalla. */
export type FallaAlta = { error: string; paso?: Paso; pide?: "cuenta" | "pin"; recargar?: boolean };
