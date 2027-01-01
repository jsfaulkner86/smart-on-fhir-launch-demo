# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Pre-launch discovery check: before redirecting to sign-in, the launch page fetches `.well-known/smart-configuration` and refuses with a clear message if the server lacks the authorize or token endpoint, PKCE `S256`, the `client-public` capability, or the capability for the launch type. Requested scopes missing from `scopes_supported` are logged as console warnings.

### Fixed

- A sign-in response whose `state` is missing, repeated or different from the one this tab sent is refused before any token request.

## [0.1.0] - 2026-12-09

### Added

- SMART App Launch 2.0 client: EHR launch and standalone launch, PKCE (S256) required.
- Server allow-list: the app signs in only to a configured FHIR server; unknown servers are refused before any sign-in.
- Minimum scopes: patient-level read of Patient, Observation and DiagnosticReport; no offline access; SMART v1 `.read` scopes for older servers.
- Lab results table that shows values, units and reference ranges as sent, marks corrected, preliminary and withdrawn results, and says "not provided" for missing data.
- Follows search paging (newest first, up to 20 pages, with a notice if more exist), shows server warnings, and explains when the server grants fewer scopes than requested.
- Unit tests, and browser tests that run both launch types against the public SMART Health IT sandbox in CI.
- Optional vendor sandbox profiles (Epic, athenahealth, eClinicalWorks) configured from `.env.local`.
- Live demo build for GitHub Pages, contributor guide, security policy, code of conduct, issue forms, Dependabot.

[Unreleased]: https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/releases/tag/v0.1.0
