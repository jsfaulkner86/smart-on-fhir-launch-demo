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

const tokenRequests = (page: Page) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/auth/token")) calls.push(r.url());
  });
  return calls;
};

test("a tampered sign-in return is refused before any token request", async ({ page }) => {
  const calls = tokenRequests(page);
  await page.goto("index.html?code=made-up&state=tampered");
  await expect(page.getByRole("alert")).toContainText("does not match a sign-in started in this tab");
  expect(page.url()).not.toContain("made-up"); // the refused code does not stay in the address bar
  expect(calls).toEqual([]);
});

test("a sign-in return without state is refused even while a sign-in is pending", async ({ page }) => {
  const calls = tokenRequests(page);
  await page.goto("launch.html"); // same origin, so the pending sign-in can be stored
  await page.evaluate((tokenUri) => {
    sessionStorage.setItem("SMART_KEY", '"pending"');
    sessionStorage.setItem("pending", JSON.stringify({ key: "pending", clientId: "x", redirectUri: "x", serverUrl: "x", tokenUri, tokenResponse: {} }));
  }, `${SANDBOX}/auth/token`);
  await page.goto("index.html?code=made-up");
  await expect(page.getByRole("alert")).toContainText("does not match a sign-in started in this tab");
  expect(calls).toEqual([]);
});
