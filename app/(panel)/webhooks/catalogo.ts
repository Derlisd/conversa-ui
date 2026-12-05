/** Los eventos a los que un endpoint se puede suscribir (enum `webhook_evento` de la API, que los vuelve a validar). */
export const EVENTOS = [
  { valor: "MENSAJE_RECIBIDO", etiqueta: "Llega un mensaje" },
  { valor: "MENSAJE_ESTADO", etiqueta: "Cambia el estado de un envío" },
] as const;

export const etiquetaDeEvento = (valor: string): string => EVENTOS.find((e) => e.valor === valor)?.etiqueta ?? valor;
