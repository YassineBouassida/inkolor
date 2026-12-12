import { expect, test } from "@playwright/test";

// /dev/3d (docs/PLAN.md P2.1, kept in the E2E=1 build): the scene starts, the slider and the
// camera presets work, and the snapshot is a real PNG.

// Headless Chromium draws WebGL in software (SwiftShader) only when allowed.
test.use({
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});

test("the playground folds, moves the camera and takes a snapshot", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/dev/3d");
  await expect(page.locator("canvas")).toBeVisible();

  const slider = page.getByRole("slider");
  await slider.fill("1");
  await expect(page.getByText("Pliage : 90°")).toBeVisible();
  for (const preset of ["Dessus", "Face", "Côté", "Vue 3/4"]) {
    await page.getByRole("button", { name: preset }).click();
  }

  await page.getByRole("button", { name: "Capture PNG" }).click();
  const capture = page.getByRole("img", { name: "Capture de la vue" });
  await expect(capture).toBeVisible();
  expect(await capture.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
  // Not a blank picture: the canvas drew something (a blank PNG this size is tiny).
  expect((await capture.getAttribute("src"))?.length ?? 0).toBeGreaterThan(20_000);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Télécharger la capture" }).click();
  expect((await download).suggestedFilename()).toBe("inkolors-3d.png");
  expect(errors).toEqual([]);
});
