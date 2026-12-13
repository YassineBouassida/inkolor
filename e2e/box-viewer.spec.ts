import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

// The 3D folding box (docs/PLAN.md P2.3) on /dev/boites (kept in the E2E=1 build): every model
// renders, folds, has its presets, its dieline with the SVG download, and a PNG snapshot.

test.use({
  viewport: { width: 1440, height: 1000 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});

test("each box model folds, frames and exports", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/dev/boites");
  const viewer = page.getByRole("region", { name: "Aperçu de la boîte" });
  await expect(viewer.locator("canvas")).toBeVisible();

  for (const [model, opens] of [
    ["mailer-0427", true],
    ["rsc-0201", false],
    ["etui-tuck", false],
  ] as const) {
    await page.selectOption("#dev-model", model);
    await expect(viewer.locator("canvas")).toBeVisible();
    const slider = viewer.getByRole("slider");
    await expect(slider).toHaveAttribute("max", opens ? "2" : "1");
    await slider.fill("0");
    await slider.fill("1");
    // "Intérieur" opens the lid: only boxes that have one.
    await expect(viewer.getByRole("button", { name: "Intérieur" })).toHaveCount(opens ? 1 : 0);
    for (const preset of ["Vue 3/4", "Dessus", "Face avant", "Arrière", "Gauche", "Droite"]) {
      await viewer.getByRole("button", { name: preset, exact: true }).click();
    }
  }

  // Back to the mailer: the lid opens with "Intérieur".
  await page.selectOption("#dev-model", "mailer-0427");
  await viewer.getByRole("button", { name: "Intérieur" }).click();
  await expect(viewer.getByRole("slider")).toHaveValue("2");

  await viewer.getByRole("button", { name: "Capture PNG" }).click();
  const capture = viewer.getByRole("img", { name: "Capture de la boîte" });
  expect((await capture.getAttribute("src"))?.length ?? 0).toBeGreaterThan(20_000);

  await viewer.getByRole("tab", { name: "Plan de découpe" }).click();
  await expect(viewer.getByRole("img", { name: "Plan de découpe de la boîte" })).toBeVisible();
  const download = page.waitForEvent("download");
  await viewer.getByRole("link", { name: "Télécharger le plan (SVG)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("plan-de-decoupe-mailer-0427.svg");
  const svg = await readFile((await file.path()) ?? "", "utf8");
  expect(svg).toContain('<g id="cut">');
  expect(svg).toContain("Schéma indicatif");
  expect(errors).toEqual([]);
});
