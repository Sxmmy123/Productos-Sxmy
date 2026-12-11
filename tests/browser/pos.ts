import { expect, type Page } from "@playwright/test";
export async function openCart(page: Page) {
  await page.getByRole("button", { name: /^Abrir carrito de / }).click();
}
export async function addClient(page: Page, name: string) {
  await page
    .getByRole("button", { name: "Agregar cliente", exact: true })
    .click();
  await page.getByLabel("Nombre del cliente", { exact: true }).fill(name);
  await page
    .getByRole("button", { name: "Iniciar pedido", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Agregar cliente", exact: true }),
  ).toHaveCount(0);
}
export async function selectClient(page: Page, name: string) {
  await page
    .getByRole("button", { name: "Cambiar cliente", exact: true })
    .click();
  const option = page.getByRole("menuitem", {
    name: `Atender a ${name}`,
    exact: true,
  });
  await option.click();
  await expect(page.locator(".capsule-client-name")).toHaveText(name);
}
