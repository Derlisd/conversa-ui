import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { limpiarPersonas, psql, sembrarPersona } from "./semilla.ts";

/**
 * La guarda de `limpiarPersonas` (docs/deuda-diferida.md 6c/6d de la API): una persona
 * con filas en `operador_audit` NO se puede borrar por la FK RESTRICT, así que la
 * limpieza tiene que borrar primero SUS filas de auditoría. Las personas de
 * `empresas.spec.ts` nunca pegan a `/operador`, así que ese camino sólo se ejerce acá.
 */
test("limpiarPersonas borra a una persona con auditoría, y sólo a esa", () => {
  const emails: string[] = [];
  const email = `e2e-semilla-${randomUUID().slice(0, 8)}@example.com`;
  const tenant = psql("SELECT id FROM tenants WHERE slug = 'operador';").trim();
  const control = `e2e-semilla-control-${randomUUID().slice(0, 8)}@example.com`;
  const controles: string[] = [];
  // Otros specs corren en paralelo y dejan auditoría real: se compara contra una persona de CONTROL propia, no contra un total.
  try {
    sembrarPersona(emails, email, tenant, "AGENTE");
    sembrarPersona(controles, control, tenant, "AGENTE");
    psql(`INSERT INTO operador_audit (usuario_id, ruta, metodo, status) SELECT id, '/e2e-semilla', 'GET', 200 FROM usuarios WHERE email = '${control}';`);
    psql(`INSERT INTO operador_audit (usuario_id, ruta, metodo, status) SELECT id, '/e2e-semilla', 'GET', 200 FROM usuarios WHERE email = '${email}';`);
    limpiarPersonas(emails);
    expect(psql(`SELECT count(*) FROM usuarios WHERE email = '${email}';`).trim()).toBe("0");
    expect(psql(`SELECT count(*) FROM operador_audit a JOIN usuarios u ON u.id = a.usuario_id WHERE u.email = '${email}';`).trim()).toBe("0");
    // No tocó la auditoría ni a la persona de control.
    expect(psql(`SELECT count(*) FROM operador_audit a JOIN usuarios u ON u.id = a.usuario_id WHERE u.email = '${control}';`).trim()).toBe("1");
  } finally {
    // Si algo falló a medias, no dejar la persona ni su auditoría (acotado a esta persona).
    psql(`DELETE FROM operador_audit WHERE ruta = '/e2e-semilla' AND usuario_id IN (SELECT id FROM usuarios WHERE email = '${email}');`);
    limpiarPersonas(emails);
    psql(`DELETE FROM operador_audit WHERE ruta = '/e2e-semilla' AND usuario_id IN (SELECT id FROM usuarios WHERE email = '${control}');`);
    limpiarPersonas(controles);
  }
});
