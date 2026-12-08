/** Los textos exactos por `capacidades_motivo` de la API; los tests de la UI y del ERP usan estos mismos. */
export const MOTIVOS_CAPACIDADES_API = {
  ERP_NO_VINCULADO: "Vinculá el ERP primero",
  CREDENCIAL_INVALIDA: "La clave del ERP dejó de valer: volvé a conectar",
  ERP_NO_RESPONDE: "Novasis no responde ahora",
  SIN_CONECTA: "La empresa no tiene Novasis Conecta contratado",
  SIN_PERMISO_CRM: "La clave del ERP no tiene permiso de CRM",
} as const;
