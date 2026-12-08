"use client";

import { Button, Nota } from "@/components/ui";

/** Plan B sin sesión: el login va en una ventana propia (dentro del iframe no se puede) y, al cerrarse, se recarga. */
export function abrirEntrar() {
  const ventana = window.open("/entrar?volver=/copiloto", "conecta-entrar", "popup,width=480,height=640");
  if (!ventana) return;
  const reloj = window.setInterval(() => {
    if (ventana.closed) {
      window.clearInterval(reloj);
      window.location.reload();
    }
  }, 500);
}

export function EntrarPopup() {
  const abrir = abrirEntrar;
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-4 p-4">
      <h1 className="font-display text-base font-semibold text-ink">Copiloto de Novasis Conecta</h1>
      <Nota tono="info">Entrá con tu cuenta de Novasis Conecta para ver los datos del cliente y pedir una sugerencia de respuesta.</Nota>
      <div>
        <Button type="button" onClick={abrir}>
          Entrar
        </Button>
      </div>
    </main>
  );
}
