import { test, expect, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const dir = process.env.E2E_DIR;
test("responsive preview and navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Responsive Landing Page/ }).click();
  await expect(page.getByText(/Great visual hierarchy/)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".local/home.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".local/mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Navigation menu" }).click();
  await page.getByRole("navigation").getByText("Verify Certificate").click();
  await page.getByLabel("Credential ID").fill("invalid");
  await page.getByRole("button", { name: "Verify certificate" }).click();
  await expect(page.getByRole("heading", { name: "INVALID" })).toBeVisible();
});
async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page.getByText(/Welcome,/)).toBeVisible({ timeout: 12000 });
}
test("student, manual reviewer, local checkout and certificate lifecycle", async ({
  page,
  browser,
}) => {
  const email = "learner@example.test",
    password = crypto.randomUUID();
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Student Example");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("main")
    .getByRole("button", { name: "Get Started" })
    .click();
  await expect(page.getByText(/Check your email/)).toBeVisible();
  const msg = readFileSync(dir + "/mail.ndjson", "utf8")
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x))
    .find((x) => x.link.includes("/verify-email"));
  await page.goto(msg.link);
  await page.getByRole("button", { name: "Verify email" }).click();
  await page.waitForURL("**/login");
  await login(page, email, password);
  await expect(
    page.getByRole("heading", { name: "Choose your first internship" }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Web Development/ }).click();
  await page
    .getByRole("button", { name: "Enroll for free" })
    .click({ timeout: 12000 });
  await page.waitForURL("**/internships");
  const offerDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download offer letter" }).click();
  expect((await offerDownload).suggestedFilename()).toMatch(/offer.pdf$/);
  await page.goto("/dashboard");
  await expect(page.getByText("0 of 3 tasks passed")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Upcoming deadlines" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".local/student-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".local/student-mobile.png", fullPage: true });
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  await expect(page.getByRole("link", { name: "My Tasks" })).toBeVisible();
  await menu.click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 800 });
  const reviewer = await browser.newPage({ baseURL: "http://127.0.0.1:5182" });
  await login(
    reviewer,
    "review@example.test",
    readFileSync(dir + "/staff", "utf8"),
  );
  for (let i = 0; i < 4; i++) {
    await page.goto("/dashboard");
    await page
      .getByRole("link", {
        name: i === 1 ? "Resubmit project" : "Continue task",
        exact: true,
      })
      .click();
    await page
      .getByLabel("Live deployment URL")
      .fill("https://demo.example.test");
    await page.getByRole("checkbox").check();
    const buffer = await page.screenshot();
    for (const kind of ["terminal", "output"])
      await page
        .locator("input[name=" + kind + "]")
        .setInputFiles({ name: "example.png", mimeType: "image/png", buffer });
    await page
      .getByLabel("Short project description")
      .fill("Student practical demonstration project evidence.");
    await page.getByRole("button", { name: "Submit for evaluation" }).click();
    await expect(page.getByText("Waiting for a reviewer")).toBeVisible({
      timeout: 18000,
    });
    await reviewer.goto("/admin/reviews");
    await reviewer.locator("summary").first().click();
    if (i === 0) {
      await reviewer.getByRole("button", { name: "Preview terminal" }).click();
      await expect(
        reviewer.getByRole("img", { name: "terminal" }),
      ).toBeVisible();
    }
    await reviewer.getByLabel("Score", { exact: true }).fill(i ? "82" : "46");
    if (i) {
      await reviewer.getByRole("combobox").selectOption("PASSED");
      await reviewer.getByRole("checkbox").check();
    }
    await reviewer
      .getByLabel("Reason for decision")
      .fill("All required demo evidence inspected by test reviewer.");
    await reviewer.getByRole("button", { name: "Record decision" }).click();
    await expect(reviewer.getByText("No matching submissions.")).toBeVisible();
  }
  await page.goto("/dashboard");
  await expect(
    page.getByText("Program complete", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("73%", { exact: true })).toBeVisible();
  await page
    .getByRole("link", { name: "View certificates", exact: true })
    .click();
  await page.getByRole("button", { name: /Get certificate/ }).click();
  await page.getByText("Simulate success").click();
  await page.getByRole("button", { name: /Add LOR.*50/ }).click();
  await page.getByText("Simulate success").click();
  const lorDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download LOR" }).click();
  expect((await lorDownload).suggestedFilename()).toMatch(/LOR.pdf$/);
  await page.getByText("View credential").click();
  await expect(page.getByRole("heading", { name: "VERIFIED" })).toBeVisible();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download certificate" }).click();
  expect((await file).suggestedFilename()).toMatch(/PIZ-.*pdf/);
  await reviewer.goto("/admin/certificates");
  reviewer.once("dialog", (dialog) => dialog.accept("Browser test revocation"));
  await reviewer.getByText("Revoke", { exact: true }).click();
  await expect(reviewer.getByText("REVOKED", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "REVOKED" })).toBeVisible();
  await reviewer.close();
});

test("home motion follows the task selection and reduced motion preference", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".pitch h1 em")).toHaveCSS(
    "animation-name",
    "rise, spectrum",
  );
  await page.getByRole("button", { name: /Responsive Landing Page/ }).click();
  await expect(page.locator(".feedback .ringScore")).toHaveCSS(
    "animation-name",
    "draw-score",
  );
  await expect(page.locator(".feedback .ringScore")).toHaveCSS(
    "--score",
    "92%",
  );
  await page
    .getByRole("heading", { name: "Featured programs" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.locator("section").filter({ hasText: "Featured programs" }).first(),
  ).toHaveAttribute("data-reveal", "true");
  await page.getByRole("button", { name: "Pause animations" }).click();
  await expect(page.locator(".paper-plane")).toHaveCSS(
    "animation-name",
    "none",
  );
  await page.getByRole("button", { name: "Play animations" }).click();
  await expect(page.locator(".paper-plane")).toHaveCSS("animation-name", "fly");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator(".pitch h1 em")).toHaveCSS(
    "animation-name",
    "none",
  );
  const task = page.getByRole("button", { name: /Responsive Landing Page/ });
  await task.focus();
  await page.keyboard.press("Enter");
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".feedback .ringScore")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator(".feedback .ringScore")).toHaveCSS(
    "--score",
    "92%",
  );
  await page.getByRole("button", { name: /E-Commerce Application/ }).click();
  await expect(
    page.getByText("Submit your project to see feedback here."),
  ).toBeVisible();
});

test("program discovery and student resources", async ({ page }) => {
  await page.goto("/programs");
  await page.getByLabel("Free certificate", { exact: true }).check();
  await expect(page.locator(".catalog-item")).toHaveCount(1);
  await page.getByRole("link", { name: /Python Programming/ }).click();
  await expect(page.getByText(/Free verified certificate/)).toBeVisible();
  await page.getByLabel("Choose duration").selectOption("15");
  await expect(page.getByText(/15 days from enrollment/)).toBeVisible();
  await page.goto("/guides");
  await page.getByLabel("Degree").selectOption("MCA");
  await page.goto("/puzzle");
  await page.locator("main .card button").first().click();
  await page.reload();
  await expect(page.locator("main .card button").first()).toBeDisabled();
  await page.goto("/career-tools/opportunities");
  await page.getByLabel("Opportunity type").selectOption("Competitions");
  await expect(page.getByText("Kaggle", { exact: false })).toBeVisible();
});
