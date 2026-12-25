/** Lo que contesta la red llega cuando quiere: antes de mover a la persona o el foco se mira si sigue donde estaba. */

let gestos = 0;
let escuchando = false;

/** Se llama al tocar; lo que devuelve dice, al contestar la API, si la persona sigue ahí y no hizo nada más (ni teclear). */
export function desdeAca(): () => boolean {
  if (!escuchando) {
    escuchando = true;
    for (const tipo of ["keydown", "pointerdown", "input"]) window.addEventListener(tipo, () => void gestos++, true);
  }
  const antes = gestos;
  const lugar = window.location.href;
  return () => gestos === antes && window.location.href === lugar;
}

/** El foco no está en uso fuera de `dentro`: se lo puede mover sin sacárselo a nadie de las manos. */
export function focoLibre(dentro: Element | null): boolean {
  const actual = document.activeElement;
  return !actual || actual === document.body || Boolean(dentro?.contains(actual));
}
