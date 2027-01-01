# SMART on FHIR launch demo

[![CI](https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![FHIR R4](https://img.shields.io/badge/FHIR-R4%204.0.1-orange.svg)](https://hl7.org/fhir/R4/)
[![SMART App Launch 2.0](https://img.shields.io/badge/SMART%20App%20Launch-2.0-green.svg)](https://hl7.org/fhir/smart-app-launch/)

A small web app that signs in to a FHIR server with **SMART App Launch** and shows a patient's **lab results safely**: corrections are marked, withdrawn results are flagged, and missing data says "not provided" instead of leaving a blank.

After you launch, the page has two tabs:

- **Lab results**: the patient's results, displayed safely.
- **Under the hood**: your own launch explained in six steps (discovery, authorize, token, identity, context, FHIR reads), with what was sent, what came back and why it matters. Tokens and other secrets are masked.

You can also **see it fail safely**: try an unknown server, a tampered sign-in return or reduced permissions, and watch how the app responds.

**▶ [Launch the live demo (EHR launch)](https://launch.smarthealthit.org/?launch_url=https%3A%2F%2Fjsfaulkner86.github.io%2Fsmart-on-fhir-launch-demo%2Flaunch.html)**: pick any test patient in the SMART launcher, then press **Launch**.
Or [open the demo directly](https://jsfaulkner86.github.io/smart-on-fhir-launch-demo/) and choose **Standalone launch**.

It runs against the public [SMART Health IT sandbox](https://launch.smarthealthit.org/), so there's nothing to register or install. **Sandbox data only:** every patient is synthetic.

It's a working companion to my [EHR integration reference architecture](https://github.com/jsfaulkner86/ehr-integration-reference-architecture).

![The Under the hood tab, explaining a launch for a synthetic sandbox patient](docs/screenshot.png)

## What it demonstrates

| Practice | Where |
|---|---|
| **Server allow-list.** The app signs in only to a configured FHIR server. An unknown `iss` is refused before any sign-in. | [`src/profiles.ts`](src/profiles.ts) |
| **PKCE required** (S256), for both EHR and standalone launch. | [`src/launch.ts`](src/launch.ts) |
| **Discovery check before sign-in.** The app reads the server's `.well-known/smart-configuration` first and stops with a plain message if it lacks the authorize or token endpoint, PKCE `S256`, `client-public`, or the launch type (`launch-ehr` / `launch-standalone`). Scopes missing from `scopes_supported` are logged as warnings, not blockers, because that list is optional and often partial. | [`src/discovery.ts`](src/discovery.ts) |
| **`state` checked on return.** A sign-in response whose `state` is missing, repeated or different is refused before any token request. | [`src/callback.ts`](src/callback.ts) |
| **ID token verified**: signature, issuer, audience and expiry are checked against the server's published keys before the app shows who signed in. | [`src/identity.ts`](src/identity.ts) |
| **Explains itself without leaking secrets**: values are masked when the launch record is built, so the display code never receives a token. | [`src/trace.ts`](src/trace.ts) |
| **Fails safely, on demand**: links that trigger an unknown server, a tampered return and a launch with reduced permissions. | [`src/failures.ts`](src/failures.ts) |
| **Minimum scopes**: patient-level read of Patient, Observation and DiagnosticReport. No `offline_access`. SMART v1 `.read` scopes for older servers. | [`src/scopes.ts`](src/scopes.ts) |
| **Safe display**: values, units and ranges shown as sent; no unit conversion or derived flags; Corrected, Preliminary and Withdrawn marked, and a result with an unknown status is labeled, never shown as final. | [`src/labs.ts`](src/labs.ts) |
| **Follows search paging**, newest results first, up to 20 pages; if more exist, the page says so. Server warnings are shown, not dropped. | [`src/fetchAll.ts`](src/fetchAll.ts) |
| **Handles narrowed consent**: reads the scopes actually granted (including SMART v2 granular scopes) and says what it can't show instead of failing. | [`src/app.ts`](src/app.ts) |

```mermaid
sequenceDiagram
    participant EHR as EHR or SMART launcher
    participant L as launch.html
    participant A as Authorization server
    participant R as index.html
    participant F as FHIR server
    EHR->>L: Open with iss (+ launch for an EHR launch)
    L->>L: Check iss against the allow-list
    alt Unknown server
        L-->>EHR: Refuse. No sign-in starts.
    else Allowed
        L->>A: Authorize with minimum scopes + PKCE (S256)
        A->>R: Redirect with code
        R->>R: Check state matches this tab's sign-in
        R->>A: Exchange code + PKCE verifier for a token
        R->>A: Read the published keys
        R->>R: Verify the ID token
        R->>F: Read Patient, Observations, DiagnosticReports (all pages)
        R->>R: Build display rows: as sent, corrections marked
    end
```

## Quick start

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Then open the [SMART launcher pre-filled with the local app](https://launch.smarthealthit.org/?launch_url=http%3A%2F%2Flocalhost%3A5173%2Flaunch.html), pick a patient and press **Launch**. Or open <http://localhost:5173> and choose **Standalone launch**.

```bash
npm test      # unit tests
npm run e2e   # browser tests: both launch types against the public sandbox
```

## Sandbox status

A sandbox is marked tested only after a real, recorded run.

| Sandbox | Status | What was checked |
|---|---|---|
| SMART Health IT public sandbox | ✅ tested 2026-12-09 | EHR and standalone launch; the results table renders with rows linked to their lab panel. Runs automatically in CI on every change. |
| Epic sandbox | *untested* | Needs an app registration in Epic's developer portal. |
| athenahealth sandbox | *untested* | Needs an app registration in athenahealth's developer portal. |
| eClinicalWorks sandbox | *untested* | Needs an app registration in eClinicalWorks' developer portal. |

To try a vendor sandbox, register your own app in that vendor's portal, copy `.env.example` to `.env.local`, and fill in the server address and client ID. The vendor profile then appears on the allow-list. Never commit `.env.local`.

## Demo vs production

This is a **public browser client**: it has no backend, so it can't keep a secret, and the SMART client library keeps the session (including the access token) in the browser tab's `sessionStorage`. That's acceptable for a sandbox demo and is why it never asks for `offline_access`.

In production, the reference architecture recommends a **confidential client behind a backend-for-frontend**: tokens stay on the server, and the browser holds only a session cookie. See [ADR-0003](https://github.com/jsfaulkner86/ehr-integration-reference-architecture/blob/HEAD/decisions/0003-public-vs-confidential-client-pkce.md) and [ADR-0006](https://github.com/jsfaulkner86/ehr-integration-reference-architecture/blob/HEAD/decisions/0006-token-and-session-storage.md). The demo requests patient-level read scopes. [ADR-0004](https://github.com/jsfaulkner86/ehr-integration-reference-architecture/blob/HEAD/decisions/0004-minimum-necessary-scopes.md) goes further in production, narrowing them by category where the server supports it. The launch checks follow [the EHR launch view](https://github.com/jsfaulkner86/ehr-integration-reference-architecture/blob/HEAD/architecture/smart-ehr-launch.md).

Display limits to know about: numbers are shown as the browser reads them, so a lab value sent as `0.10` appears as `0.1`; times are shown in the lab's own local time without the offset.

Other things a production deployment adds: a strict Content Security Policy, server-side audit logging of every FHIR read, and per-vendor handling recorded in the [EHR comparison matrix](https://github.com/jsfaulkner86/ehr-integration-reference-architecture/blob/HEAD/playbook/ehr-comparison-matrix.md).

## Roadmap

- Record runs against the Epic, athenahealth and eClinicalWorks sandboxes in the status table.
- Group results under their DiagnosticReport panel, with a collapsible view.
- Show result history for a test over time.
- A backend-for-frontend variant that keeps tokens on the server.

## Contributing and security

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately as described in [SECURITY.md](SECURITY.md), and never include real patient data anywhere in this repository. Changes are listed in the [CHANGELOG](CHANGELOG.md).

## License

[MIT](LICENSE). By John Faulkner, EHR Integration Solution Architect · [LinkedIn](https://www.linkedin.com/in/johnathonfaulkner)
