/**
 * React vacía un `<form action>` cuando la acción termina, aunque haya vuelto con un error. Con `recargar` (la sesión ya es de otra
 * empresa) lo escrito tiene que quedar a la vista para copiarlo antes de recargar. Va en el `<form>`:
 * `{...conservarLoEscrito(estado.recargar)}`.
 *
 * La marca va en el DOM y no en un ref: React escribe los atributos y vacía el formulario en el mismo paso, antes de cualquier efecto.
 */
export const conservarLoEscrito = (conservar: boolean | undefined) => ({ "data-conservar": conservar ? "" : undefined, ref: escucharReset });

function escucharReset(formulario: HTMLFormElement | null) {
  if (!formulario) return;
  const frenar = (e: Event) => {
    if (e.target !== formulario || !("conservar" in formulario.dataset)) return;
    e.preventDefault();
    // Los controles de Radix también escuchan el `reset` y volverían a su valor inicial.
    e.stopImmediatePropagation();
  };
  formulario.addEventListener("reset", frenar, true);
  return () => formulario.removeEventListener("reset", frenar, true);
}
