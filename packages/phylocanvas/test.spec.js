import { test, expect } from "@playwright/test";

const DISPLAY = "**/api/datasets/__test__/display";

test("renders the tree", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
    await expect(page.getByText("Please wait...")).toBeHidden();
    await page.waitForTimeout(1000);
    await expect(page).toHaveScreenshot("tree.png", { threshold: 0 });
});

test("overlays the loading message", async ({ page }) => {
    let release;
    const released = new Promise((resolve) => (release = resolve));
    await page.route(DISPLAY, async (route) => {
        await released;
        await route.continue();
    });
    await page.goto("/");
    await expect(page.getByText("Please wait...")).toBeVisible();
    const viewport = page.locator(".h-screen.overflow-hidden").last();
    const position = await viewport.boundingBox();
    expect(position.y).toBe(0);
    await expect(page).toHaveScreenshot("loading.png", { threshold: 0 });
    release();
    await expect(page.getByText("Please wait...")).toBeHidden();
    expect(await viewport.boundingBox()).toEqual(position);
});

test("overlays the error message", async ({ page }) => {
    await page.route(DISPLAY, (route) => route.fulfill({ contentType: "text/plain", body: "invalid" }));
    await page.goto("/");
    await expect(page.getByText("No valid trees found.")).toBeVisible();
    expect((await page.locator(".h-screen.overflow-hidden").last().boundingBox()).y).toBe(0);
    await expect(page).toHaveScreenshot("error.png", { threshold: 0 });
    await page.locator('[data-description="sidebutton collapse"]').click();
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("error_collapsed.png", { threshold: 0 });
});
