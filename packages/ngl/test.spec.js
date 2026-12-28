import { test, expect } from "@playwright/test";

async function open(page) {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const loaded = page.waitForResponse("**/api/datasets/__test__/display");
    await page.goto("/");
    expect((await loaded).ok()).toBe(true);
    await expect(page.locator("canvas")).toBeVisible();
    return errors;
}

async function choose(page, current, option) {
    await page.getByTitle(current, { exact: true }).click();
    const menu = page.locator(".n-base-select-menu").filter({ visible: true }).last();
    const item = menu.locator(".n-base-select-option").filter({ hasText: new RegExp(`^${option}$`) });
    await menu.hover();
    while ((await item.count()) === 0) {
        await page.mouse.wheel(0, 100);
    }
    await item.click();
}

test("renders the test structure", async ({ page }) => {
    const errors = await open(page);
    await page.waitForTimeout(1000);
    await expect(page).toHaveScreenshot("cartoon.png");
    expect(errors).toEqual([]);
});

test("applies display mode, opacity and background changes", async ({ page }) => {
    const errors = await open(page);
    await choose(page, "Cartoon", "Surface");
    const slider = page.locator(".n-slider").last();
    await slider.scrollIntoViewIfNeeded();
    const box = await slider.boundingBox();
    for (const fraction of [0.8, 0.6, 0.4, 0.3]) {
        await slider.click({ position: { x: box.width * fraction, y: box.height / 2 } });
    }
    await expect(page.getByRole("textbox").last()).toHaveValue(/^0\.[23]\d*$/);
    await choose(page, "Light", "Dark");
    await page.mouse.move(0, 0);
    await page.waitForTimeout(2000);
    await expect(page.getByText("Failed to render visualization")).toHaveCount(0);
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page).toHaveScreenshot("surface.png");
    expect(errors).toEqual([]);
});

test("shows the error message", async ({ page }) => {
    await page.route("**/api/datasets/__test__/display", (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto("/");
    await expect(page.getByText(/^Failed to render visualization:/)).toBeVisible();
    await expect(page.locator("canvas")).toBeHidden();
    await expect(page).toHaveScreenshot("message.png");
});
