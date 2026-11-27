// Página de andamiaje. La Task 3 la convierte en una redirección.
export default function Inicio() {
  return (
    <main style={{ padding: "48px 32px" }}>
      <h1 style={{ fontFamily: "var(--fuente-display)", color: "var(--acento)" }}>
        Consola del operador
      </h1>
      <p style={{ color: "var(--apagado)" }}>Andamiaje: tokens y fuentes.</p>
      <code style={{ fontFamily: "var(--fuente-datos)" }}>conversa-ui</code>
    </main>
  );
}
