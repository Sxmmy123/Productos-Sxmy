import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.route("https://**", (route) => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem("qa-role", "admin");
  });
});
test("restored authentication never shows the public catalog or login", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("navigation", { name: "Navegacion principal" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ingresar", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByPlaceholder("Buscar producto o codigo")).toBeVisible();
});
test("POS persists multiple orders, retries safely, then prints a nonempty note", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "Aumentar Motorreductor 9V amarillo",
      exact: true,
    })
    .first()
    .click();
  await page.getByRole("button", { name: "Nueva venta" }).click();
  await page
    .getByRole("button", {
      name: "Aumentar Arduino Uno con cable",
      exact: true,
    })
    .first()
    .click();
  await page.reload();
  await expect(page.locator(".cart-lines")).toContainText("Arduino Uno");
  await page
    .getByRole("button", { name: "Nota de venta", exact: true })
    .click();
  await page.getByLabel("Cliente", { exact: true }).fill("Cliente prueba");
  await page.evaluate(() => localStorage.setItem("qa-sale-error", "1"));
  await page.getByRole("button", { name: "Crear nota", exact: true }).click();
  await expect(
    page.getByText("Conexion interrumpida", { exact: false }),
  ).toBeVisible();
  await page.evaluate(() => localStorage.removeItem("qa-sale-error"));
  await page.getByRole("button", { name: "Reintentar confirmacion" }).click();
  await expect(page.locator(".note-preview")).toContainText("Arduino Uno");
  await page.evaluate(() => {
    window.print = () => {};
  });
  await page.getByRole("button", { name: "Imprimir", exact: true }).click();
  await expect(page.locator("#print-note")).toContainText("Cliente prueba");
});
test("products edit image in a centered fixed portal and filters find broken images", async ({
  page,
}) => {
  await page.goto("/#/productos");
  await page
    .getByRole("button", {
      name: "Cambiar imagen de Motorreductor 9V amarillo",
      exact: true,
    })
    .click();
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  const bounds = await modal.boundingBox();
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(750);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Opciones", exact: true }).click();
  await page.getByRole("menuitem", { name: "Sin imagen", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".products-table tbody tr")).toHaveCount(1);
});
test("purchase saves the interpreted list independently from inventory updates", async ({
  page,
}) => {
  await page.goto("/#/compras");
  await page
    .getByLabel("Lista de pedido", { exact: true })
    .fill("30 motores 300 Bs y 12 cautines");
  await page
    .getByRole("button", { name: "Interpretar lista", exact: true })
    .click();
  await expect(page.getByText("Subio precio", { exact: true })).toBeVisible();
  await expect(page.getByText("840,00 Bs", { exact: false })).toBeVisible();
  await page
    .getByRole("button", { name: "Registrar compra", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirmar registro", exact: true })
    .click();
  await expect(page.getByText("Registrada", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Aplicar al inventario (1)", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("9,50");
  await page
    .getByRole("button", { name: "Confirmar cambios", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: "Compras registradas" }).click();
  await expect(page.locator(".purchase-history-header")).toContainText(
    "840,00",
  );
});
for (const width of [360, 768, 1440])
  test(`responsive ${width}px: modules, theme and layout`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: 860 });
    await page.goto("/#/analisis");
    await expect(page.locator(".rank-name").first()).toContainText(
      "Interruptor",
    );
    await page.screenshot({
      path: `test-results/analysis-light-${width}.png`,
      fullPage: true,
    });
    if (width < 900)
      await page.getByRole("button", { name: "Abrir menu" }).click();
    await page.locator(".sidebar-theme .mantine-Switch-track").click();
    await expect(
      page.getByRole("switch", { name: "Modo oscuro" }),
    ).toBeChecked();
    if (width < 900)
      await page.getByRole("button", { name: "Cerrar menu" }).click();
    await expect
      .poll(
        async () =>
          (await page.locator(".recharts-bar-rectangle").first().boundingBox())
            ?.height || 0,
      )
      .toBeGreaterThan(120);
    await page.screenshot({
      path: `test-results/analysis-dark-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.goto("/#/productos");
    await expect(page.locator(".products-table")).toBeVisible();
    if (width < 900)
      await page.getByRole("button", { name: "Abrir menu" }).click();
    await page.getByRole("link", { name: "Tienda", exact: true }).click();
    await expect(
      page.getByPlaceholder("Buscar producto o codigo"),
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 900));
    const search = await page
      .getByPlaceholder("Buscar producto o codigo")
      .boundingBox();
    expect(search!.y).toBeGreaterThanOrEqual(57);
    await page.screenshot({
      path: `test-results/pos-dark-${width}.png`,
      fullPage: false,
    });
    expect(errors).toEqual([]);
  });
test("cashier role cannot see or open administrator user management", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("qa-role", "cajero"));
  await page.goto("/#/cajeros");
  await expect(
    page.getByRole("link", { name: "Cajeros", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByPlaceholder("Buscar producto o codigo")).toBeVisible();
});
test("barcode entry, Pushbuy and global search work without reloading modules", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByPlaceholder("Buscar producto o codigo");
  await search.fill("001");
  await search.press("Enter");
  await expect(page.locator(".cart-lines")).toContainText("Motorreductor");
  await page.locator(".pos-toolbar .mantine-Switch-track").click();
  await page
    .getByRole("button", { name: "Comprar Arduino Uno con cable", exact: true })
    .click();
  await expect(page.locator(".cart-lines")).toContainText("Arduino");
  await page.getByRole("button", { name: "Buscar productos o notas" }).click();
  await page.getByLabel("Busqueda global", { exact: true }).fill("Protoboard");
  await page.locator(".search-result").first().click();
  await expect(page.getByPlaceholder("Nombre o codigo")).toHaveValue("003");
  await expect(page.locator(".products-table tbody tr")).toHaveCount(1);
});
test("inventory cards use five columns and six with the collapsed sidebar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#/productos");
  await page.getByRole("img", { name: "Tarjetas", exact: true }).click();
  await expect(page.locator(".inventory-grid")).toBeVisible();
  expect(
    await page
      .locator(".inventory-grid")
      .evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      ),
  ).toBe(5);
  await page.screenshot({ path: "test-results/products-cards-desktop.png" });
  await page.getByRole("button", { name: "Contraer menu" }).click();
  expect(
    await page
      .locator(".inventory-grid")
      .evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      ),
  ).toBe(6);
});
test("all paper sizes have visible content and the correct physical ticket width", async ({
  page,
}) => {
  await page.goto("/#/historial");
  await page
    .getByRole("button", { name: "Imprimir nota 000001", exact: true })
    .click();
  await expect(page.locator(".note-preview")).toContainText("Motorreductor");
  await page.evaluate(() => {
    window.print = () => {};
  });
  for (const [label, mm] of [
    ["80 mm", 80],
    ["58 mm", 58],
    ["Carta", 0],
  ] as const) {
    await page
      .getByRole("textbox", { name: "Formato de impresion", exact: true })
      .click();
    await page.getByRole("option", { name: label, exact: true }).click();
    await page.getByRole("button", { name: "Imprimir", exact: true }).click();
    await expect(page.locator("#print-note")).toContainText("Motorreductor");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#print-note .note-page")).toBeVisible();
    if (mm)
      expect(
        (await page.locator("#print-note .note-page").boundingBox())!.width,
      ).toBeCloseTo((mm * 96) / 25.4, 0);
    await page.pdf({
      path: `test-results/note-${mm || "letter"}.pdf`,
      printBackground: true,
      preferCSSPageSize: true,
    });
    await page.emulateMedia({ media: "screen" });
  }
});
test("mobile purchases stay inside the viewport after interpretation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/#/compras");
  await page
    .getByLabel("Lista de pedido", { exact: true })
    .fill("Lista de ejemplo");
  await page
    .getByRole("button", { name: "Interpretar lista", exact: true })
    .click();
  await expect(page.locator(".purchase-table tbody tr")).toHaveCount(3);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/purchases-mobile.png",
    fullPage: true,
  });
});
