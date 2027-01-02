<div align="center">

# SMART on FHIR launch demo

**A clinician opens your app from a patient's chart. What has to go right?**

A working example of an app that opens on the right patient, asks for little, and never hides a result that changed.

[![Live demo](https://img.shields.io/badge/live_demo-try_it-0b5c66)](https://jsfaulkner86.github.io/smart-on-fhir-launch-demo/)
[![CI](https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[**Try the demo**](https://jsfaulkner86.github.io/smart-on-fhir-launch-demo/) ·
[When to use it](#when-would-i-use-it) ·
[Questions to ask](#questions-to-ask-before-you-connect) ·
[The thinking](#the-thinking-behind-it) ·
[For technical teams](#for-technical-teams) ·
[FAQ](#faq)

<img src="docs/demo.gif" width="860" alt="The demo in four steps. The app opens from a patient's chart and shows lab results. It answers six questions about how the visit was checked. A system it does not know tries to open it and is refused. A page of made-up results shows one withdrawn and crossed out, and one marked corrected.">

</div>

## What is this about?

Hospitals keep patient charts in an electronic health record (EHR) system. Clinicians also
use apps made by other companies, and those apps work best when they open from the chart.

Say a clinician is looking at a patient and wants to see her lab results in your app. If the
app is not connected, they sign in again and search for her name again. That is slow, and it
is a chance to open the wrong person.

When it is connected, one click should be enough. But your app now has to get these right:

- Is this really the hospital's system?
- Who is the clinician, and which patient are they looking at?
- What is the app allowed to see?
- If the lab took a result back, will the clinician know?

This demo opens from a test chart, answers those questions, and shows its work.

## When would I use it?

| You are | It helps when |
|---|---|
| **A health app CEO or product lead** | A hospital asks, "Does your app open inside our record system?" |
| **A hospital executive** | You are deciding what to require before an outside app opens from your charts |
| **On the technical team** | You have been asked to build this and want a working example |

> [!IMPORTANT]
> This is an example to learn from, not a product, and not for clinical use. Every patient is
> invented. It has been tested with one public test system, and with no hospital's own system.

## Questions to ask before you connect

Take these into the meeting where someone proposes opening an app from the chart.

1. How many clicks does it take today, and how many will it take after?
2. What is the least information the app needs, and can we refuse the rest?
3. What does the app show when it is not allowed to see something?
4. What does a clinician see when the lab corrects a result or takes it back?
5. Who tests it with our system and our workflows, not the vendor's?
6. Who do clinicians call when it does not open?

## The thinking behind it

This is part of a living portfolio on healthcare and architecture. The code matters less
than the decisions in it, and every decision has a cost.

| We decided | Because | What it costs |
|---|---|---|
| **Open only for systems we already know** | An app that trusts any system can be sent to a false one. | Every new hospital has to be set up first. |
| **Take the patient from the chart** | Every extra search is a chance to open the wrong person. | The app depends on the record system to send the right one. |
| **Ask to read, never to change** | An app that shows lab results has no reason to edit a chart. | Anything that needs to write back is a separate decision. |
| **Keep a withdrawn result on the screen, crossed out** | Someone may have already acted on it. If it disappears, nobody knows to look again. | A busier screen. |
| **Say "not provided" instead of leaving a blank** | A blank can be read as normal. | The gaps in the data are there for everyone to see. |
| **Show what the lab sent, without judging it** | Deciding what a number means is a clinician's job. | Less polished, on purpose. |

**Questions still open**

- When a lab corrects a result, who makes sure the clinician who saw the first one knows?
- It works with a test system. How would you prove it works with yours, on a busy Monday?
- How many clicks will a clinician forgive before they stop opening your app?
- If a patient asked who had opened her results, could you tell her?

**The other half of the story:** here, a clinician opens an app from the chart. In the
[EHR Agent Connector](https://github.com/jsfaulkner86/ehr-agent-connector), the hospital's AI
assistant comes to the app instead.

Disagree, or have seen it done better?
[Tell us](https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/issues/new/choose).

---

# For technical teams

[![FHIR R4](https://img.shields.io/badge/FHIR-R4%204.0.1-555)](https://hl7.org/fhir/R4/)
[![SMART App Launch 2.0](https://img.shields.io/badge/SMART%20App%20Launch-2.0-555)](https://hl7.org/fhir/smart-app-launch/)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)

A browser app, in TypeScript, that signs in to a FHIR server with **SMART App Launch** (EHR
and standalone launch, PKCE required) and shows a patient's lab results. It runs against the
public [SMART Health IT sandbox](https://launch.smarthealthit.org/), so there is nothing to
register. It is a working companion to the
[EHR integration reference architecture](https://github.com/jsfaulkner86/ehr-integration-reference-architecture).

**Jump to:** [Quick start](#quick-start) · [What it demonstrates](#what-it-demonstrates) ·
[How it works](#how-it-works) · [Adapt it](#adapt-it-to-your-app) ·
[Sandbox status](#sandbox-status) · [Before production](#demo-vs-production)

## Quick start

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Then open the [SMART launcher pre-filled with the local app](https://launch.smarthealthit.org/?launch_url=http%3A%2F%2Flocalhost%3A5173%2Flaunch.html), pick a patient and press **Launch**. Or open <http://localhost:5173> and choose **Open the app from a chart**.

```bash
npm test      # unit tests
npm run e2e   # browser tests: both launch types against the public sandbox
```

## What it demonstrates

| Practice | Where |
|---|---|
| **Server allow-list.** The app signs in only to a configured FHIR server. An unknown `iss` is refused before any sign-in. | [`src/profiles.ts`](src/profiles.ts) |
| **PKCE required** (S256), for both EHR and standalone launch. | [`src/launch.ts`](src/launch.ts) |
| **Discovery check before sign-in.** The app reads the server's `.well-known/smart-configuration` first and stops with a plain message if it lacks the authorize or token endpoint, PKCE `S256`, `client-public`, or the launch type (`launch-ehr` / `launch-standalone`). Scopes missing from `scopes_supported` are logged as warnings, not blockers, because that list is optional and often partial. | [`src/discovery.ts`](src/discovery.ts) |
| **`state` checked on return.** A sign-in response whose `state` is missing, repeated or different is refused before any token request. | [`src/callback.ts`](src/callback.ts) |
| **ID token verified**: signature, issuer, audience and expiry are checked against the server's published keys before the app shows who signed in. | [`src/identity.ts`](src/identity.ts) |
| **Explains itself without leaking secrets**: each step leads with a plain answer built from the visitor's own launch, and values are masked when the launch record is built, so the display code never receives a token. | [`src/trace.ts`](src/trace.ts) |
| **Fails safely, on demand**: links that trigger an unknown server, a tampered return, reduced permissions and a page of changed results. | [`src/failures.ts`](src/failures.ts), [`src/example.ts`](src/example.ts) |
| **Minimum scopes**: patient-level read of Patient, Observation and DiagnosticReport. No `offline_access`. SMART v1 `.read` scopes for older servers. | [`src/scopes.ts`](src/scopes.ts) |
| **Safe display**: values, units and ranges shown as sent; no unit conversion or derived flags; Corrected, Preliminary and Withdrawn marked, and a result with an unknown status is labeled, never shown as final. | [`src/labs.ts`](src/labs.ts) |
| **Follows search paging**, newest results first, up to 20 pages; if more exist, the page says so. Server warnings are shown, not dropped. | [`src/fetchAll.ts`](src/fetchAll.ts) |
| **Handles narrowed consent**: reads the scopes actually granted (including SMART v2 granular scopes) and says what it can't show instead of failing. | [`src/app.ts`](src/app.ts) |

## How it works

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

## Adapt it to your app

| Step | Change |
|---|---|
| 1. Name the systems you trust | Add each one to the allow-list in [`src/profiles.ts`](src/profiles.ts), with the client ID it gave you. |
| 2. Ask for less | Edit the scopes in [`src/scopes.ts`](src/scopes.ts). Start with the fewest you can. |
| 3. Show your own data | Replace the lab search in [`src/app.ts`](src/app.ts) and the display rules in [`src/labs.ts`](src/labs.ts). |
| 4. Keep the refusals | Run [`e2e/launch.spec.ts`](e2e/launch.spec.ts) after every change. It checks that unknown systems and tampered sign-ins stay refused. |
| 5. Move the tokens off the browser | See [Demo vs production](#demo-vs-production) before any real patient is involved. |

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

## FAQ

**Does it work with my EHR?**
It follows open standards, but it has only been tested with the public sandbox. See
[Sandbox status](#sandbox-status).

**Is it HIPAA compliant?**
No software is compliant by itself, and this makes no such claim. It uses invented patients.

**Does it store anything?**
No server of its own, and nothing after the browser tab closes. Sign-in details stay in that
tab until then.

**Does it say whether a result is good or bad?**
No. If the lab sent a flag, it shows the flag. It never adds one.

**Why does the demo have a page of made-up results?**
The sandbox patient has no corrected or withdrawn results, and those are the ones that matter most.

## Contributing and security

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately as described in [SECURITY.md](SECURITY.md), and never include real patient data anywhere in this repository. Changes are listed in the [CHANGELOG](CHANGELOG.md).

## License

[MIT](LICENSE). By John Faulkner, EHR Integration Solution Architect · [LinkedIn](https://www.linkedin.com/in/johnathonfaulkner)
