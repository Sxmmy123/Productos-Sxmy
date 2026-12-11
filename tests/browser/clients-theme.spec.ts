import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ context, page }) => {
  await context.route("https://**", (route) => route.abort());
  await page.addInitScript(() => localStorage.setItem("qa-role", "admin"));
});

async function addClient(page: Page, name: string) {
  await page
    .getByRole("button", { name: "Agregar cliente", exact: true })
    .click();
  await page.getByLabel("Nombre del cliente", { exact: true }).fill(name);
  await page
    .getByRole("button", { name: "Iniciar pedido", exact: true })
    .click();
}
async function openCart(page: Page) {
  await page.getByRole("button", { name: /^Abrir carrito de / }).click();
}

test("client FAB restores separate orders after closing the page and removes only a completed client", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await addClient(page, "Ana");
  await expect(page.locator(".client-position")).toHaveText("1 / 1");
  await page
    .getByRole("button", {
      name: "Aumentar Motorreductor 9V amarillo",
      exact: true,
    })
    .first()
    .click();
  await openCart(page);
  await page.getByLabel("Descuento Bs", { exact: true }).fill("1.50");
  await addClient(page, "Luis");
  await page
    .getByRole("button", {
      name: "Aumentar Arduino Uno con cable",
      exact: true,
    })
    .first()
    .click();
  await expect(page.locator(".client-position")).toHaveText("2 / 2");
  await page
    .getByRole("button", { name: "Cliente anterior", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: /^Abrir carrito de Ana: 1 unidades, 13,50 Bs/,
    }),
  ).toBeVisible();
  await expect(
    page
      .locator(".pos-product")
      .filter({ hasText: "Motorreductor 9V amarillo" })
      .first()
      .locator(".selected-count"),
  ).toHaveText("1");
  await page
    .getByRole("button", { name: "Cliente siguiente", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: /^Abrir carrito de Luis: 1 unidades, 18,00 Bs/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Venta pendiente" }),
  ).toHaveCount(0);
  await expect(page.getByText(/^Venta [12]$/)).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("sxmy-orders:v1:admin")!).orders[1]
            .items.length,
      ),
    )
    .toBe(1);
  await page.close();

  const restored = await context.newPage();
  await restored.setViewportSize({ width: 1440, height: 900 });
  await restored.goto("/");
  await expect(restored.getByRole("dialog")).toHaveCount(0);
  await openCart(restored);
  await expect(restored.locator(".cart-lines")).toContainText("Arduino Uno");
  await expect(restored.getByLabel("Cliente del pedido")).toHaveValue("Luis");
  await restored
    .getByRole("button", { name: "Cliente anterior", exact: true })
    .click();
  await expect(restored.locator(".cart-lines")).toContainText("Motorreductor");
  await expect(restored.getByLabel("Descuento Bs")).toHaveValue("1.5");
  await restored
    .getByRole("button", { name: "Cliente siguiente", exact: true })
    .click();
  await restored
    .getByRole("button", { name: "Nota de venta", exact: true })
    .click();
  await restored.evaluate(() => localStorage.setItem("qa-sale-error", "1"));
  await restored
    .getByRole("button", { name: "Crear nota", exact: true })
    .click();
  await expect(
    restored.getByRole("dialog", { name: "Nota de venta", exact: true }),
  ).toContainText("Conexion interrumpida");
  await expect(restored.locator(".client-position")).toHaveText("2 / 2");
  await restored.evaluate(() => localStorage.removeItem("qa-sale-error"));
  await restored
    .getByRole("button", { name: "Reintentar confirmacion" })
    .click();
  await expect(restored.locator(".note-preview")).toContainText("Luis");
  await restored.keyboard.press("Escape");
  await expect(restored.locator(".client-position")).toHaveText("1 / 1");
  await expect(
    restored.getByRole("button", { name: /^Abrir carrito de Luis:/ }),
  ).toHaveCount(0);
  await openCart(restored);
  await expect(restored.getByLabel("Cliente del pedido")).toHaveValue("Ana");
  await expect(restored.locator(".cart-lines")).toContainText("Motorreductor");
  await restored.keyboard.press("Escape");
  await restored.getByRole("link", { name: "Productos", exact: true }).click();
  await expect(restored.locator(".client-dock")).toBeHidden();
  await restored.getByRole("link", { name: "Tienda", exact: true }).click();
  await expect(restored.locator(".client-position")).toHaveText("1 / 1");
  await expect(
    restored.getByRole("button", { name: /^Abrir carrito de Ana: 1 unidades/ }),
  ).toBeVisible();
  await restored.reload();
  await expect(restored.locator(".client-position")).toHaveText("1 / 1");
  await openCart(restored);
  await expect(restored.getByLabel("Cliente del pedido")).toHaveValue("Ana");
  await restored.keyboard.press("Escape");
  await restored.screenshot({
    path: "test-results/clients-desktop.png",
    animations: "disabled",
  });
});

for (const width of [320, 360, 768]) {
  test(`floating client controls fit ${width}px and stay usable inside the cart`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await addClient(page, "Ana");
    await page
      .getByRole("button", {
        name: "Aumentar Motorreductor 9V amarillo",
        exact: true,
      })
      .first()
      .click();
    await openCart(page);
    await expect(page.getByRole("dialog").locator(".cart-lines")).toContainText(
      "Motorreductor",
    );
    await addClient(page, "Luis");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    for (const name of ["Maria Fernanda Lopez", "Pedro", "Daniel", "Carmen"])
      await addClient(page, name);
    await expect(page.locator(".client-position")).toHaveText("6 / 6");
    await page.evaluate(() => window.scrollTo(0, 700));
    const dock = page.getByRole("region", { name: "Carritos de clientes" });
    const bounds = await dock.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(800);
    await expect(
      page.getByRole("button", { name: "Cliente siguiente", exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "Cliente anterior", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Seleccionar cliente: Daniel",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page
      .getByRole("button", { name: "Cliente siguiente", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Seleccionar cliente: Carmen",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page
      .getByRole("button", { name: "Seleccionar cliente: Carmen", exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: "Atender a Ana", exact: true })
      .click();
    await expect(page.locator(".client-position")).toHaveText("1 / 6");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await openCart(page);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Cliente del pedido")).toHaveValue("Ana");
    await expect(dialog.locator(".cart-lines")).toContainText("Motorreductor");
    await expect(
      dialog.getByRole("button", { name: "Nota de venta", exact: true }),
    ).toBeInViewport();
    await expect(
      page.getByRole("button", { name: "Agregar cliente", exact: true }),
    ).toBeInViewport();
    await page
      .getByRole("button", { name: "Agregar cliente", exact: true })
      .focus();
    await expect(
      page.getByRole("button", { name: "Agregar cliente", exact: true }),
    ).toBeFocused();
    await page.mouse.move(2, 2);
    await page.screenshot({
      path: `test-results/clients-cart-${width}.png`,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await page.reload();
    await expect(page.locator(".client-position")).toHaveText("1 / 6");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Abrir menu" }).click();
    await page
      .getByRole("button", { name: "Activar modo oscuro", exact: true })
      .click();
    await page.getByRole("button", { name: "Cerrar menu" }).click();
    await expect(page.locator("html")).not.toHaveClass(/theme-changing/);
    await page.screenshot({
      path: `test-results/clients-store-${width}.png`,
      animations: "disabled",
    });
  });
}

test("theme colors interpolate slowly in both directions and do not animate print", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".pos-grid")).toBeVisible();
  const light = await page
    .locator("body")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  // Capture the real CSS transition in-page before tracing overhead can outlast it.
  async function sampleTheme(name: string) {
    return page.getByRole("button", { name, exact: true }).evaluate(
      (button) =>
        new Promise<{ color: string; duration: number | string }>((resolve) => {
          const body = document.body;
          const capture = (event: TransitionEvent) => {
            if (
              event.target !== body ||
              event.propertyName !== "background-color"
            )
              return;
            body.removeEventListener("transitionrun", capture);
            const transition = body
              .getAnimations()
              .find(
                (animation) =>
                  animation instanceof CSSTransition &&
                  animation.transitionProperty === "background-color",
              )!;
            transition.pause();
            transition.currentTime = 350;
            resolve({
              color: getComputedStyle(body).backgroundColor,
              duration: transition.effect!.getTiming().duration,
            });
            transition.play();
          };
          body.addEventListener("transitionrun", capture);
          (button as HTMLButtonElement).click();
        }),
    );
  }
  const animated = await sampleTheme("Activar modo oscuro");
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    "dark",
  );
  expect(animated.color).not.toBe(light);
  expect(animated.color).not.toBe("rgb(23, 26, 29)");
  expect(animated.duration).toBe(700);
  await expect(page.locator("html")).not.toHaveClass(/theme-changing/);
  await expect
    .poll(() =>
      page
        .locator("body")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    .toBe("rgb(23, 26, 29)");
  const returning = await sampleTheme("Activar modo claro");
  expect(returning.duration).toBe(700);
  expect(returning.color).not.toBe(light);
  expect(returning.color).not.toBe("rgb(23, 26, 29)");
  await page.emulateMedia({ media: "print" });
  expect(
    await page
      .locator("body")
      .evaluate((el) => getComputedStyle(el).transitionDuration),
  ).toBe("0s");
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("html")).not.toHaveClass(/theme-changing/);
  await expect
    .poll(() =>
      page
        .locator("body")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    .toBe(light);
});

test("reduced-motion theme changes remain instant", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Activar modo oscuro", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    "dark",
  );
  await expect(page.locator("html")).not.toHaveClass(/theme-changing/);
  await expect
    .poll(() =>
      page
        .locator("body")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    .toBe("rgb(23, 26, 29)");
});
