import AxeBuilder from "@axe-core/playwright";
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

/** Opens Under the hood and checks the six steps, this launch's identity, and that no token is on the page. */
async function expectUnderTheHood(page: Page, fhirUser: string) {
  const step = (title: string) => page.locator(".step").filter({ has: page.locator("h4", { hasText: title }) });
  await page.getByRole("tab", { name: "How it was checked" }).click();
  await expect(page.locator(".step")).toHaveCount(6);
  await expect(page.locator(".step .badge")).toHaveText(Array(6).fill("Passed"));
  await expect(step("Identity")).toContainText(fhirUser);

  for (const more of await page.locator(".more > summary").all()) await more.click();
  await page.locator(".request details").first().click(); // include raw JSON in the check below
  const tokens = await page.evaluate(() => {
    const session = JSON.parse(sessionStorage.getItem(JSON.parse(sessionStorage.getItem("SMART_KEY") ?? '""')) ?? "{}");
    return [session.tokenResponse?.access_token, session.tokenResponse?.id_token, session.codeVerifier, session.key];
  });
  const html = await page.content();
  for (const secret of tokens) {
    expect(secret).toBeTruthy();
    expect(html).not.toContain(secret);
  }

  await page.reload();
  await page.getByRole("tab", { name: "How it was checked" }).click();
  await expect(page.locator(".step .badge")).toHaveText(Array(6).fill("Passed"));
}

test("ehr launch shows lab results", async ({ page }) => {
  const iss = encodeURIComponent(`${SANDBOX}/fhir`);
  await page.goto(`launch.html?iss=${iss}&launch=${sim(settings(0, 0))}`);
  await expectLabResults(page);
  await expectUnderTheHood(page, `Practitioner/${PRACTITIONER}`);
});

test("standalone launch shows lab results", async ({ page }) => {
  const iss = encodeURIComponent(`${SANDBOX}/sim/${sim(settings(3, 1))}/fhir`);
  await page.goto(`launch.html?iss=${iss}`);
  await expectLabResults(page);
  await expectUnderTheHood(page, `Patient/${PATIENT}`);
});

test("an unknown server is refused before any sign-in", async ({ page }) => {
  await page.goto("launch.html?iss=https%3A%2F%2Fevil.example%2Ffhir&launch=x");
  await expect(page.getByRole("alert")).toContainText("not configured to connect to evil.example");
  expect(page.url()).toContain("/launch.html");
});

test("the signed-in page fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`launch.html?iss=${encodeURIComponent(`${SANDBOX}/fhir`)}&launch=${sim(settings(0, 0))}`);
  await expectLabResults(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBe(0);
  await page.getByRole("tab", { name: "How it was checked" }).click();
  expect(await overflow()).toBe(0);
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

test("a patient-only launch explains what it can't show, and never asks for results", async ({ page }) => {
  const searches: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/Observation") || r.url().includes("/DiagnosticReport")) searches.push(r.url());
  });
  const iss = encodeURIComponent(`${SANDBOX}/sim/${sim(settings(3, 1))}/fhir`);
  await page.goto(`launch.html?iss=${iss}&demo=patient-only`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Tremblay/, { timeout: 30_000 });
  await expect(page.getByText("This sign-in does not allow lab results, so none are shown.")).toBeVisible();
  await expect(page.getByText("No lab results found")).toHaveCount(0);
  expect(searches).toEqual([]);
});

test("safe failures keep the visitor's session", async ({ page }) => {
  await page.goto(`launch.html?iss=${encodeURIComponent(`${SANDBOX}/fhir`)}&launch=${sim(settings(0, 0))}`);
  await expectLabResults(page);
  for (const [name, message] of [
    ["A sign-in that was tampered with", "stopped before asking for anything"],
    ["A system we do not know", "not configured to connect to unknown.example"],
  ] as const) {
    await page.getByRole("tab", { name: "How it was checked" }).click();
    await page.getByRole("link", { name }).click();
    await expect(page.getByRole("alert")).toContainText(message);
    await page.getByRole("link", { name: "Go back" }).click();
    await expectLabResults(page);
  }
});

test("the welcome page offers the safe failures", async ({ page }) => {
  await page.goto("index.html");
  await expect(page.getByRole("heading", { name: "Now see it hold back" })).toBeVisible();
});

test("a token error that echoes the code does not show it", async ({ page }) => {
  await page.route("**/auth/token", (route) => route.fulfill({
    status: 400,
    contentType: "text/plain",
    headers: { "access-control-allow-origin": "*" },
    body: `bad request: ${route.request().postData()}`,
  }));
  await page.goto("launch.html");
  await page.evaluate((tokenUri) => {
    sessionStorage.setItem("SMART_KEY", '"pending-state"');
    sessionStorage.setItem("pending-state", JSON.stringify({
      key: "pending-state", clientId: "x", redirectUri: "x", serverUrl: "x", tokenUri, tokenResponse: {}, codeVerifier: "verifier-secret",
    }));
  }, `${SANDBOX}/auth/token`);
  await page.goto("index.html?code=code-secret&state=pending-state");
  await expect(page.getByRole("alert")).toContainText("[hidden]");
  expect(await page.content()).not.toMatch(/code-secret|verifier-secret/);
});

test("one click opens the app from a chart, on the right patient", async ({ page }) => {
  await page.goto("index.html");
  await page.getByRole("link", { name: "Open the app from a chart" }).click();
  await expectLabResults(page);
  await page.getByRole("tab", { name: "How it was checked" }).click();
  await expect(page.locator(".step").nth(4)).toContainText("Nobody had to search for the name again.");
});

test("shows results that changed, without losing the session", async ({ page }) => {
  await page.goto("index.html");
  await page.getByRole("link", { name: "Results that changed" }).click();
  await expect(page.getByText("These results are made up")).toBeVisible();
  await expect(page.locator("tr.withdrawn")).toContainText("Withdrawn");
  await page.getByRole("link", { name: "Go back" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("What has to go right?");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`accessible in ${colorScheme} mode, and fits a phone`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 360, height: 800 });
    const check = async () => {
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    };
    await page.goto("index.html?example=changed-results");
    await check();
    await page.goto("index.html");
    await check();
    await page.getByRole("link", { name: "Open the app from a chart" }).click();
    await expectLabResults(page);
    await check();
    await page.getByRole("tab", { name: "How it was checked" }).click();
    for (const more of await page.locator(".more > summary").all()) await more.click();
    await check();
  });
}
