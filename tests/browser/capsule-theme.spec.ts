import { test, expect } from "@playwright/test";
import { addClient, openCart, selectClient } from "./pos";
test.beforeEach(async ({ context, page }) => {
  await context.route("https://**", (route) => route.abort());
  await page.addInitScript(() => localStorage.setItem("qa-role", "admin"));
});

test("capsule persists separate orders and only removes a successfully completed client", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.locator(".capsule-cart")).toHaveCount(1);
  await addClient(page, "Ana");
  await page
    .getByRole("button", {
      name: "Aumentar Motorreductor 9V amarillo",
      exact: true,
    })
    .first()
    .click();
  await openCart(page);
  await page.getByLabel("Descuento Bs", { exact: true }).fill("1.5");
  await addClient(page, "Luis");
  await page
    .getByRole("button", {
      name: "Aumentar Arduino Uno con cable",
      exact: true,
    })
    .first()
    .click();
  await selectClient(page, "Ana");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".capsule-total")).toHaveText("13,50 Bs");
  await selectClient(page, "Luis");
  await page.close();
  page = await context.newPage();
  await page.goto("/");
  await expect(page.locator(".capsule-client-name")).toHaveText("Luis");
  await expect(page.locator(".capsule-position")).toHaveText("2/2");
  await openCart(page);
  await expect(page.locator(".cart-lines")).toContainText("Arduino Uno");
  await page
    .getByRole("button", { name: "Nota de venta", exact: true })
    .click();
  await page.evaluate(() => localStorage.setItem("qa-sale-error", "1"));
  await page.getByRole("button", { name: "Crear nota", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Nota de venta", exact: true }),
  ).toContainText("Conexion interrumpida");
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("sxmy-orders:v1:admin")!).orders.length,
    ),
  ).toBe(2);
  await page.evaluate(() => localStorage.removeItem("qa-sale-error"));
  await page.getByRole("button", { name: "Reintentar confirmacion" }).click();
  await expect(page.locator(".note-preview")).toContainText("Luis");
  await page.keyboard.press("Escape");
  await expect(page.locator(".capsule-position")).toHaveText("1/1");
  await expect(page.locator(".capsule-client-name")).toHaveText("Ana");
  await expect(page.locator(".capsule-total")).toHaveText("13,50 Bs");
});

for (const width of [320, 360, 768, 1440])
  test(`mouse drag switches clients at ${width}px without opening a note`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    for (const name of [
      "Ana",
      "Luis",
      "Maria Fernanda Lopez",
      "Pedro",
      "Daniel",
    ])
      await addClient(page, name);
    await selectClient(page, "Maria Fernanda Lopez");
    const rail = page.locator(".capsule-client");
    const bounds = (await rail.boundingBox())!;
    await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + 25);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.7 - 70, bounds.y + 25, {
      steps: 12,
    });
    await page.mouse.up();
    await expect(page.locator(".capsule-client-name")).toHaveText("Pedro");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("menu")).toHaveCount(0);
    const panel = (await page.locator(".sale-capsule").boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    await page.mouse.move(2, 2);
    await page.screenshot({
      path: `test-results/capsule-light-${width}.png`,
      animations: "disabled",
    });
    await rail.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".capsule-client-name")).toHaveText(
      "Maria Fernanda Lopez",
    );
    await rail.click();
    await expect(page.getByRole("menuitem")).toHaveCount(5);
    await page.keyboard.press("Escape");
    await expect(rail).toHaveAttribute("aria-expanded", "false");
    if (width < 900) {
      await page.getByRole("button", { name: "Abrir menu" }).click();
    }
    await page
      .getByRole("button", { name: "Activar modo oscuro", exact: true })
      .click();
    if (width < 900)
      await page.getByRole("button", { name: "Cerrar menu" }).click();
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-theme-transition",
      /./,
    );
    await page.screenshot({
      path: `test-results/capsule-dark-${width}.png`,
      animations: "disabled",
    });
    await page.reload();
    await expect(page.locator(".capsule-client-name")).toHaveText(
      "Maria Fernanda Lopez",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
  });

test("native touch swipe switches clients without opening the cart", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  await context.route("https://**", (route) => route.abort());
  await context.addInitScript(() => localStorage.setItem("qa-role", "admin"));
  const page = await context.newPage();
  try {
    await page.goto("/");
    for (const name of ["Ana", "Luis", "Pedro"]) await addClient(page, name);
    await selectClient(page, "Luis");
    const rail = page.locator(".capsule-client");
    const box = (await rail.boundingBox())!;
    const client = await context.newCDPSession(page);
    const x = box.x + box.width * 0.75,
      y = box.y + 28;
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let step = 1; step <= 8; step++) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x - step * 10, y }],
      });
      await page.waitForTimeout(22);
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.locator(".capsule-client-name")).toHaveText("Pedro");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("menu")).toHaveCount(0);
    await rail.tap();
    await expect(page.getByRole("menuitem")).toHaveCount(3);
    await page
      .getByRole("menuitem", { name: "Atender a Ana", exact: true })
      .tap();
    await expect(page.locator(".capsule-client-name")).toHaveText("Ana");
    await page.screenshot({
      path: "test-results/capsule-touch.png",
      animations: "disabled",
    });
  } finally {
    await context.close();
  }
});

test("theme crossfades snapshots in both directions without per-element repaints", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".pos-grid")).toBeVisible();
  for (const [buttonName, scheme] of [
    ["Activar modo oscuro", "dark"],
    ["Activar modo claro", "light"],
  ]) {
    const measure = await page
      .getByRole("button", { name: buttonName, exact: true })
      .evaluate(
        (button) =>
          new Promise<any>((resolve) => {
            const original = document.startViewTransition.bind(document);
            document.startViewTransition = ((update: any) => {
              const transition = original(update);
              document.startViewTransition = original;
              void transition.ready
                .then(() => {
                  const animations = document.documentElement
                    .getAnimations({ subtree: true })
                    .filter((a) =>
                      (a.effect as KeyframeEffect)?.pseudoElement?.includes(
                        "view-transition-",
                      ),
                    );
                  for (const animation of animations) {
                    animation.pause();
                    animation.currentTime = 325;
                  }
                  const style = getComputedStyle(
                    document.documentElement,
                    "::view-transition-new(root)",
                  );
                  resolve({
                    duration: style.animationDuration,
                    opacity: Number(style.opacity),
                    elements: document.body.getAnimations().length,
                    scheme: document.documentElement.dataset.mantineColorScheme,
                    count: animations.length,
                  });
                  for (const animation of animations) animation.play();
                })
                .catch((error) => resolve({ error: String(error) }));
              return transition;
            }) as typeof document.startViewTransition;
            (button as HTMLButtonElement).click();
          }),
      );
    expect(measure.error).toBeUndefined();
    expect(measure.scheme).toBe(scheme);
    expect(measure.duration).toBe("0.65s");
    expect(measure.opacity).toBeGreaterThan(0);
    expect(measure.opacity).toBeLessThan(1);
    expect(measure.count).toBeGreaterThanOrEqual(2);
    expect(measure.elements).toBe(0);
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-theme-transition",
      /./,
    );
  }
});

test("reduced motion and older browsers still change themes safely", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Activar modo oscuro", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    "dark",
  );
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-theme-transition",
    /./,
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() =>
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: undefined,
    }),
  );
  await page
    .getByRole("button", { name: "Activar modo claro", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    "light",
  );
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-theme-transition",
    /./,
  );
  expect(errors).toEqual([]);
});
