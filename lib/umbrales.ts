/**
 * Los umbrales que SÓLO usa la consola. Los que usan las consultas de la API
 * (qué cuenta como "sin despachar", cuándo una medición es "rancia") viven en
 * la API: un número, una sola fuente. `umbrales.test.ts` fija cada uno por su
 * valor literal, sin importar la constante, para que cambiarlo sea una decisión.
 */

/** Con menos mensajes salientes que esto una tasa no es una tasa: 3 de 3 fallados es 100 % de nada. */
export const TASA_PISO_MENSAJES = 20;
/** % de fallados desde el que la tasa es "media". */
export const TASA_MEDIA_PCT = 25;
/** % de fallados desde el que la tasa es "alta". */
export const TASA_ALTA_PCT = 50;
/**
 * Días que una empresa puede estar sin canal o sin personas antes de avisar. La base real no distingue 3 de 7
 * (sus dos empresas reales tienen 40 días): el número no sale de una medición, es un plazo de onboarding.
 */
export const EMPRESA_INCOMPLETA_DIAS = 3;
/**
 * Horas sin mensajes entrantes desde las que un canal "dejó de recibir". También es el plazo de gracia de un
 * canal nuevo: antes de esto no tuvo tiempo de recibir nada ni de que Meta confirmara el webhook.
 */
export const SILENCIO_ENTRANTE_HORAS = 24;
/**
 * Horas que un canal de Meta tiene para confirmar el webhook (handshake) antes de alertar. Mismo valor que el
 * silencio entrante por ahora, pero son dos decisiones distintas y se van a querer mover por separado.
 */
export const HANDSHAKE_GRACIA_HORAS = 24;
