import type { Page } from "@playwright/test";

/**
 * `POST /auth/login` admite 10 por minuto por IP (`@Throttle`), y la suite gasta 6
 * por corrida: dos corridas seguidas agotan la ventana. La consola ya muestra el
 * mensaje correcto en pantalla; este helper lo lee para que el rojo del arnés
 * nombre la causa en vez de culpar a la API o al seed (el fallo lejos de su causa
 * que el Step 8 quería evitar).
 */
export async function denunciarThrottle(page: Page): Promise<void> {
  const aviso = page.getByRole("alert").filter({ hasText: "Demasiados intentos" });
  if ((await aviso.count()) > 0) {
    throw new Error(
      "POST /auth/login admite 10 por minuto por IP y la ventana está agotada (una corrida completa gasta 6): " +
        "esperá un minuto y volvé a correr. No es un fallo de la API ni de las credenciales.",
    );
  }
}
