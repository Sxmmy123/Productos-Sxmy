import { test, expect, type Page } from "@playwright/test";
async function openCart(page: Page) {
  await page.getByRole("button", { name: /^Abrir carrito de / }).click();
}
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
  await page
    .getByRole("button", { name: "Agregar cliente", exact: true })
    .click();
  await page
    .getByLabel("Nombre del cliente", { exact: true })
    .fill("Cliente prueba");
  await page
    .getByRole("button", { name: "Iniciar pedido", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Aumentar Arduino Uno con cable",
      exact: true,
    })
    .first()
    .click();
  await page.reload();
  await openCart(page);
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

test("new purchase products prefill a listed sale price, preserve it in the draft and save the reviewed value", async ({
  page,
}) => {
  await page.goto("/#/compras");
  await page
    .getByLabel("Lista de pedido", { exact: true })
    .fill("12 cautines de madera compra total 240 Bs, venta 32.50 Bs");
  await page
    .getByRole("button", { name: "Interpretar lista", exact: true })
    .click();
  await expect(page.locator(".purchase-table tbody tr").nth(1)).toContainText(
    "Venta: 32,50 Bs",
  );
  await page.reload();
  const row = page.locator(".purchase-table tbody tr").nth(1);
  await row
    .getByRole("button", { name: "Registrar producto", exact: true })
    .click();
  const modal = page.getByRole("dialog"),
    sale = modal.getByLabel("Precio de venta Bs", { exact: true });
  await expect(sale).toBeEnabled();
  await expect(sale).toHaveValue("32.5");
  await sale.fill("33.25");
  await page.screenshot({
    path: "test-results/purchase-listed-sale.png",
    animations: "disabled",
  });
  await modal
    .getByRole("button", { name: "Confirmar producto", exact: true })
    .click();
  await expect(modal).toHaveCount(0);
  await page.getByRole("link", { name: "Productos", exact: true }).click();
  await page.getByPlaceholder("Nombre o codigo").fill("Cautin de madera");
  await expect(page.locator(".products-table tbody tr")).toHaveCount(1);
  await expect(page.locator(".products-table tbody tr")).toContainText("33,25");
});

test("missing listed sales stay empty and do not leak from another product on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/#/compras");
  await page
    .getByLabel("Lista de pedido", { exact: true })
    .fill(
      "12 cautines de madera venta 32.50 Bs; 12 cautines de plastico compra 300 Bs",
    );
  await page
    .getByRole("button", { name: "Interpretar lista", exact: true })
    .click();
  const tableRows = page.locator(".purchase-table tbody tr");
  await tableRows
    .nth(1)
    .getByRole("button", { name: "Registrar producto", exact: true })
    .click();
  let modal = page.getByRole("dialog");
  await expect(
    modal.getByLabel("Precio de venta Bs", { exact: true }),
  ).toHaveValue("32.5");
  await expect(
    modal.getByRole("button", { name: "Confirmar producto", exact: true }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  await tableRows
    .nth(2)
    .getByRole("button", { name: "Registrar producto", exact: true })
    .click();
  modal = page.getByRole("dialog");
  await expect(
    modal.getByLabel("Precio de venta Bs", { exact: true }),
  ).toBeEnabled();
  await expect(
    modal.getByLabel("Precio de venta Bs", { exact: true }),
  ).toHaveValue("");
  await modal
    .getByRole("button", { name: "Confirmar producto", exact: true })
    .click();
  await expect(modal).toContainText("Escribe el precio de venta.");
  const bounds = await modal.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.width).toBeLessThanOrEqual(360);
  await page.screenshot({
    path: "test-results/purchase-no-sale-mobile.png",
    animations: "disabled",
  });
});
for (const width of [320, 360, 768, 1440])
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
    await page
      .getByRole("button", { name: "Activar modo oscuro", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Activar modo claro", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    if (width < 900)
      await page.getByRole("button", { name: "Cerrar menu" }).click();
    await page
      .getByRole("tab", { name: "Ventas por dia", exact: true })
      .click();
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
  await openCart(page);
  await expect(page.locator(".cart-lines")).toContainText("Motorreductor");
  await page.keyboard.press("Escape");
  await page
    .locator(".sidebar-toggles .preference-toggle")
    .first()
    .locator(".mantine-Switch-track")
    .click();
  await page
    .getByRole("button", { name: "Comprar Arduino Uno con cable", exact: true })
    .click();
  await openCart(page);
  await expect(page.locator(".cart-lines")).toContainText("Arduino");
  await page.keyboard.press("Escape");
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
    await expect(page.locator("#print-note")).toHaveAttribute(
      "data-print-format",
      mm === 80 ? "ticket80" : mm === 58 ? "ticket58" : "letter",
    );
    await expect(page.locator("#print-note")).toContainText("Motorreductor");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#print-note .note-page")).toBeVisible();
    if (mm)
      await expect
        .poll(() =>
          page
            .locator("#print-note .note-page")
            .evaluate((element) => element.getBoundingClientRect().width),
        )
        .toBeCloseTo((mm * 96) / 25.4, 0);
    const pdf = await page.pdf({
      path: `test-results/note-${mm || "letter"}.pdf`,
      printBackground: true,
      preferCSSPageSize: true,
    });
    const mediaBox = pdf
      .toString("latin1")
      .match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    expect(mediaBox).not.toBeNull();
    const expectedWidth = mm ? (mm * 72) / 25.4 : 612;
    expect(Math.abs(Number(mediaBox![1]) - expectedWidth)).toBeLessThan(1);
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

test("sidebar controls are unique, explained and settings keep only sounds and printing", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("switch", { name: "Pushbuy", exact: true }),
  ).toHaveCount(1);
  await page.getByRole("switch", { name: "Modo tactil", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText("Aumenta el tamano");
  const sizes = await page
    .locator(".sidebar-toggles .mantine-Switch-track")
    .evaluateAll((elements) =>
      elements.map((e) => ({
        width: e.getBoundingClientRect().width,
        height: e.getBoundingClientRect().height,
      })),
    );
  expect(sizes[0]).toEqual(sizes[1]);
  await page
    .getByRole("button", { name: "Activar modo oscuro", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Activar modo claro", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Mi configuracion", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("switch", { name: "Sonidos de venta" }),
  ).toBeVisible();
  await expect(dialog.getByRole("switch", { name: "Pushbuy" })).toHaveCount(0);
  await expect(dialog.getByLabel("Apariencia")).toHaveCount(0);
  await expect(dialog.getByLabel("Formato de impresion")).toBeVisible();
  await page.screenshot({
    path: "test-results/settings-clean.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Contraer menu" }).click();
  await page.locator(".sidebar-toggles .preference-toggle").first().hover();
  await expect(
    page.getByRole("tooltip").filter({ hasText: "Agrega una unidad" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/sidebar-collapsed-help.png",
    animations: "disabled",
  });
});

test("desktop uses only the floating cart and products fill the former side panel space", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "Detalles de Motorreductor 9V amarillo",
      exact: true,
    })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Componente para proyectos",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".desktop-cart, .pos-cart-tools")).toHaveCount(0);
  await expect(page.locator(".client-cart-fab")).toHaveCount(1);
  await expect(
    page.getByRole("button", {
      name: /^Abrir carrito de Sin nombre: 0 unidades/,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Aumentar Motorreductor 9V amarillo",
      exact: true,
    })
    .first()
    .click();
  const columns = await page
    .locator(".pos-grid")
    .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  expect(columns).toBe(4);
  const grid = await page.locator(".pos-grid").boundingBox();
  const workspace = await page.locator(".pos-workspace").boundingBox();
  expect(grid!.width).toBeCloseTo(workspace!.width, 0);
  await page.screenshot({
    path: "test-results/store-cart-icon-desktop.png",
    animations: "disabled",
  });
  await openCart(page);
  await expect(page.getByRole("dialog").locator(".cart-lines")).toContainText(
    "Motorreductor",
  );
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator(".desktop-cart")).toHaveCount(0);
  await expect(page.locator(".client-cart-fab")).toHaveCount(1);
  await openCart(page);
  await expect(page.getByRole("dialog").locator(".cart-lines")).toContainText(
    "Motorreductor",
  );
});

test("analysis defaults to top products and exposes quick periods before custom dates", async ({
  page,
}) => {
  await page.goto("/#/analisis");
  await expect(
    page.getByRole("tab", { name: "Mas vendidos", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  const periods = page.getByRole("group", { name: "Periodo de analisis" });
  await expect(periods.getByRole("button")).toHaveCount(6);
  for (const label of [
    "1 dia",
    "3 dias",
    "7 dias",
    "1 mes",
    "3 meses",
    "1 a\u00f1o",
  ]) {
    await periods.getByRole("button", { name: label, exact: true }).click();
    await expect(
      periods.getByRole("button", { name: label, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("tab", { name: "Ventas por dia", exact: true }).click();
  await expect(page.locator(".analysis-chart")).toBeVisible();
  await page.getByLabel("Desde", { exact: true }).fill("2020-01-01");
  await page.getByLabel("Hasta", { exact: true }).fill("2020-01-02");
  await page.getByRole("button", { name: "Aplicar rango" }).click();
  await expect(
    page.getByRole("tab", { name: "Ventas por dia", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByText("No hay ventas en este periodo.", { exact: true }),
  ).toBeVisible();
});

test("history corrects a client, retains failed input and reprints the corrected note", async ({
  page,
}) => {
  await page.goto("/#/historial");
  const original = await page
    .locator(".sale-row")
    .first()
    .locator(".sale-amount")
    .innerText();
  await page
    .getByRole("button", { name: "Editar cliente de nota 000001", exact: true })
    .click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Cliente", { exact: false }).fill("Samuel corregido");
  await page.evaluate(() => localStorage.setItem("qa-customer-error", "1"));
  await modal.getByRole("button", { name: "Guardar cliente" }).click();
  await expect(modal).toContainText("Conexion interrumpida");
  await expect(modal.getByLabel("Cliente", { exact: false })).toHaveValue(
    "Samuel corregido",
  );
  await page.evaluate(() => localStorage.removeItem("qa-customer-error"));
  await modal.getByRole("button", { name: "Guardar cliente" }).click();
  await expect(modal).toHaveCount(0);
  await expect(
    page.locator(".sale-row").first().locator(".sale-amount"),
  ).toHaveText(original);
  await page
    .getByRole("button", { name: "Imprimir nota 000001", exact: true })
    .click();
  await expect(page.locator(".note-preview")).toContainText("Samuel corregido");
});

test("mobile uses one cart entry and sidebar Pushbuy stays reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /^Abrir carrito de / }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("switch", { name: "Pushbuy", exact: true }).check();
  await expect(
    page.getByRole("switch", { name: "Pushbuy", exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Cerrar menu" }).click();
  await page
    .getByRole("button", {
      name: "Detalles de Motorreductor 9V amarillo",
      exact: true,
    })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Componente para proyectos",
  );
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", {
      name: /^Abrir carrito de Sin nombre: 0 unidades/,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Comprar Motorreductor 9V amarillo",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: /^Abrir carrito de Sin nombre: 1 unidades/ })
    .click();
  await expect(page.getByRole("dialog").locator(".cart-lines")).toContainText(
    "Motorreductor",
  );
  await page.screenshot({
    path: "test-results/mobile-cart-single.png",
    animations: "disabled",
  });
});
