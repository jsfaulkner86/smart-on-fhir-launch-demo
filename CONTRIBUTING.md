# Contributing

Bug reports, sandbox reports and pull requests are welcome.

## Ground rules

- **Sandbox data only.** Never use real patient data, real credentials or production endpoints. See [SECURITY.md](SECURITY.md).
- **No secrets in git.** Vendor client IDs go in `.env.local`, which is git-ignored. `.env.example` shows the names.
- **Display what the lab sent.** No unit conversion, no derived flags, and missing data says "not provided". Changes to these rules start with a test in `src/labs.test.ts`.
- **Cite the source** for vendor-specific behavior: the vendor's own developer documentation, or the [SMART App Launch](https://hl7.org/fhir/smart-app-launch/) specification.

## Development

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # unit tests
npm run e2e     # browser tests against the public SMART sandbox
```

## Pull requests

1. Write the failing test first, then the change.
2. Keep pull requests small: one topic each.
3. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
