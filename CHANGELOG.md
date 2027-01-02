# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Results that changed**: a page of made-up results showing how the app marks withdrawn, corrected, preliminary and missing results, which the public sandbox patient does not have.
- One click opens the app from a synthetic patient's chart, without the launcher's settings page.
- Dark mode, and automated accessibility checks in light and dark on a phone-sized screen.
- Pre-launch discovery check: before redirecting to sign-in, the launch page fetches `.well-known/smart-configuration` and refuses with a clear message if the server lacks the authorize or token endpoint, PKCE `S256`, the `client-public` capability, or the capability for the launch type. Requested scopes missing from `scopes_supported` are logged as console warnings.
- **Under the hood** tab (now **How it was checked**): explains the visitor's own launch in six steps (discovery, authorize, token, identity, context, FHIR reads) with the values sent and received. Tokens, codes and other secrets are masked before display.
- ID token verification: signature, issuer, audience and expiry are checked against the server's published keys before the signed-in user is shown.
- **See it fail safely** (now **Now see it hold back**): links that trigger an unknown server, a tampered sign-in return and a patient-only launch.

### Changed

- **Vendor-neutral.** No record-system vendor is named in code, tests or documents. The vendor settings in `.env.local` are now numbered (`VITE_SYSTEM_1_ISS`, `VITE_SYSTEM_1_CLIENT_ID`, and optional `_LABEL` and `_SMART_VERSION`), for up to nine systems. **Breaking** if you had filled in the old ones.
- The demo and README open in plain language. The six launch steps are now questions with plain answers, built from the visitor's own launch, with the technical detail one click away. The tab is now called **How it was checked**.
- If a FHIR read fails, the page shows the error alongside the launch steps instead of replacing everything. Lab results are not shown without their patient, and "No lab results found" appears only after a search was made.
- Discovery no longer warns about scopes that a server lists in SMART v1 wording, such as `patient/*.*`.
- The lab table scrolls inside its own box on narrow screens.

### Fixed

- The lab results table can be scrolled with the keyboard.
- A sign-in response whose `state` is missing, repeated or different from the one this tab sent is refused before any token request.

## [0.1.0] - 2026-12-09

### Added

- SMART App Launch 2.0 client: EHR launch and standalone launch, PKCE (S256) required.
- Server allow-list: the app signs in only to a configured FHIR server; unknown servers are refused before any sign-in.
- Minimum scopes: patient-level read of Patient, Observation and DiagnosticReport; no offline access; SMART v1 `.read` scopes for older servers.
- Lab results table that shows values, units and reference ranges as sent, marks corrected, preliminary and withdrawn results, and says "not provided" for missing data.
- Follows search paging (newest first, up to 20 pages, with a notice if more exist), shows server warnings, and explains when the server grants fewer scopes than requested.
- Unit tests, and browser tests that run both launch types against the public SMART Health IT sandbox in CI.
- Optional profiles for other record systems, configured from `.env.local`.
- Live demo build for GitHub Pages, contributor guide, security policy, code of conduct, issue forms, Dependabot.

[Unreleased]: https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/releases/tag/v0.1.0
