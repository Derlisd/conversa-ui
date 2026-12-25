const vistos = new WeakSet<HTMLFormElement>();

/**
 * Lo que se escribe antes de que la página termine de cargar queda en el campo, pero React no se entera: en un campo controlado
 * desaparece la próxima vez que se dibuja. Esto lo escribe de nuevo, ahora con React escuchando. Una sola vez por formulario.
 */
export async function recuperarLoEscrito(formulario: HTMLFormElement | null) {
  if (!formulario || vistos.has(formulario)) return;
  vistos.add(formulario);
  // Primero se juntan todos: con el primer aviso React vuelve a dibujar y pisa a los que todavía no conoce.
  const pendientes: (() => void)[] = [];
  for (const c of Array.from(formulario.elements)) {
    if (c instanceof HTMLInputElement && (c.type === "checkbox" || c.type === "radio")) {
      const marcado = c.checked;
      // Un radio se avisa solo por el que quedó elegido.
      if (marcado === c.defaultChecked || (c.type === "radio" && !marcado)) continue;
      pendientes.push(() => {
        c.checked = !marcado;
        c.click();
      });
    } else if (c instanceof HTMLSelectElement) {
      // El que Radix pone escondido detrás de su lista no lo toca la persona.
      const elegido = c.value;
      if (c.getAttribute("aria-hidden") === "true" || c.multiple || elegido === inicialDe(c)) continue;
      pendientes.push(() => {
        c.value = elegido;
        c.dispatchEvent(new Event("change", { bubbles: true }));
      });
    } else if (c instanceof HTMLTextAreaElement || (c instanceof HTMLInputElement && c.type !== "hidden" && c.type !== "file")) {
      const escrito = c.value;
      if (escrito === c.defaultValue) continue;
      pendientes.push(() => {
        // React descarta el aviso si el valor es el último que vio: se le hace ver el inicial y se escribe por debajo de él.
        c.value = c.defaultValue;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c), "value")!.set!.call(c, escrito);
        c.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
  }
  // De a uno y fuera del efecto, para que React dibuje entre uno y otro: si no, dos casillas calculan sobre la misma lista vieja.
  for (const avisar of pendientes) {
    await null;
    avisar();
  }
}

const inicialDe = (s: HTMLSelectElement) => (Array.from(s.options).find((o) => o.defaultSelected) ?? s.options[0])?.value;
