import { expect, test, type Page } from "@playwright/test";

/**
 * Runs both SMART launch types against the public SMART Health IT sandbox.
 * The launcher carries its settings as a base64url JSON list; these set a fixed synthetic
 * patient and practitioner, and skip the simulated login and consent screens (no passwords).
 */
const PATIENT = "dbf9798e-4b52-4cd9-a9eb-ec36149c859a"; // synthetic (Synthea) test patient with labs
const PRACTITIONER = "5067298"; // synthetic sandbox practitioner
const SANDBOX = "https://launch.smarthealthit.org/v/r4";

const sim = (list: unknown[]) => Buffer.from(JSON.stringify(list)).toString("base64url");
// [launch type, patient, practitioner, encounter, skip login, skip consent, in-EHR frame, ..., pkce, ...]
const settings = (type: number, skip: 0 | 1) => [type, PATIENT, PRACTITIONER, "AUTO", skip, skip, 0, "", "", "", "", "", "", "", 0, 1, ""];

async function expectLabResults(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Tremblay/, { timeout: 30_000 });
  await expect(page.getByText("Synthetic sandbox patient")).toBeVisible();
  await expect(page.locator("table tbody tr").first()).toBeVisible();
  expect(await page.locator("table tbody tr").count()).toBeGreaterThan(0);
  // Results are linked to their lab panel (a DiagnosticReport), and show a value with units.
  await expect(page.locator("table .panel").first()).toBeVisible();
  await expect(page.locator("table tbody tr").first().locator("td").nth(3)).not.toHaveText("");
}

test("ehr launch shows lab results", async ({ page }) => {
  const iss = encodeURIComponent(`${SANDBOX}/fhir`);
  await page.goto(`launch.html?iss=${iss}&launch=${sim(settings(0, 0))}`);
  await expectLabResults(page);
});

test("standalone launch shows lab results", async ({ page }) => {
  const iss = encodeURIComponent(`${SANDBOX}/sim/${sim(settings(3, 1))}/fhir`);
  await page.goto(`launch.html?iss=${iss}`);
  await expectLabResults(page);
});

test("an unknown server is refused before any sign-in", async ({ page }) => {
  await page.goto("launch.html?iss=https%3A%2F%2Fevil.example%2Ffhir&launch=x");
  await expect(page.getByRole("alert")).toContainText("not configured to connect to evil.example");
  expect(page.url()).toContain("/launch.html");
});
