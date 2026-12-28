import { test, expect } from "@playwright/test";

const TRACKS = [
    { key: "First", observation: "0" },
    { key: "Second", observation: "1" },
];

const URL = `/?tracks=${encodeURIComponent(JSON.stringify(TRACKS))}`;

test("renders the diagram", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator(".venn-circle")).toHaveCount(2);
    await page.waitForTimeout(1500);
    await expect(page).toHaveScreenshot("venn.png", { threshold: 0 });
});

test("overlays the error message", async ({ page }) => {
    await page.route("**/api/datasets/__test__?**", (route) =>
        route.fulfill({ status: 500, json: { err_msg: "No data." } }),
    );
    await page.goto(URL);
    await expect(page.getByText(/^Failed to render:/)).toBeVisible();
    expect((await page.locator("svg.h-screen").boundingBox()).y).toBe(0);
    await expect(page).toHaveScreenshot("message.png", { threshold: 0 });
    await page.locator('[data-description="sidebutton collapse"]').click();
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("message_collapsed.png", { threshold: 0 });
});
