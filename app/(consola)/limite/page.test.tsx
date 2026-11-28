import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Limite from "./page";

it("/limite nombra el throttle y no promete que no haya problemas", () => {
  const html = renderToStaticMarkup(<Limite />);
  expect(html).toContain("429");
  expect(html).toContain("throttle");
  expect(html).toContain("NO significa que no haya problemas");
  expect(html).toContain('href="/hoy"');
});
