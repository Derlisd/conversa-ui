/** Lo que pasa al cambiar dónde atiende una empresa. Lo dicen igual sus ajustes y la consola del operador. */
export const CONSECUENCIAS = {
  CONECTA:
    "Las conversaciones se van a atender en la bandeja de Conecta. Chatwoot deja de actualizarse y lo que alguien responda desde ahí no le llega al cliente. Las conversaciones abiertas siguen como están; el historial de notas de Chatwoot no se importa.",
  CHATWOOT: "Las conversaciones vuelven a sincronizarse con Chatwoot. Las notas escritas en Conecta no se suben, y los agentes dejan de poder usar la bandeja de Conecta.",
} as const;
