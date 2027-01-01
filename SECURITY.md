# Security Policy

## Scope

Standard includes a public profile viewer, an Apps Script endpoint with lookup, signup, and analytics operations, and Worker code for crawler responses. Public profile data and enabled aggregate analytics are intentionally exposed. The authenticated profile editor is a separate project.

## Reporting a vulnerability

Send vulnerability reports privately to **security@tccards.tn**. Describe the component, reproduction steps, observed impact, and any relevant sanitized request/response. Do not attach real profile records, spreadsheet exports, credentials, session tokens, or private user data. Avoid public disclosure while an issue is unresolved.

## Security boundaries

- Treat all returned `Form` fields as public. Do not place confidential values in a field returned by profile lookup.
- The browser contains public deployment URLs and identifiers. Never put privileged credentials or secrets in these files.
- Profile lookup and Worker HTML use escaping for returned content. Preserve context-appropriate output encoding in card templates, popup markup, and crawler responses.
- Analytics events and summaries are handled by Apps Script. Preserve event allowlists and the backend's `DevMode`/analytics-enabled checks; do not rely on UI visibility as access control.
- The Apps Script GET router also exposes signup, statistics, links, duplicate checks, and other branches. Review the endpoint's entire router and deployment access whenever changing it.
- The static site, Apps Script, Worker, spreadsheet, and Editor are independently deployed. Review access and configuration at each boundary.
- Standard sends browser analytics events and uses a third-party public GitHub contributions API when the corresponding widget is enabled. Keep transmitted data limited to what those features require.

Current main-branch code and active deployments are the intended maintenance scope. Reports are reviewed by maintainers; this policy does not promise a response deadline.
