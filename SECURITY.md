# Security Policy

## Supported code

Security fixes are intended for the current Standard profile implementation and its live deployment. Older copies and experimental deployments may not receive fixes.

## Reporting a vulnerability

Please do not publish exploitable details in a public issue. Send a private report to **security@tccards.tn** with:

- The affected component (profile page, renderer, popup, Apps Script endpoint, or Cloudflare Worker).
- Steps to reproduce and the impact you observed.
- A proof of concept or relevant request/response details, if available.

Do not include real users’ private profile data, credentials, API keys, or spreadsheet contents in a report.

## Security notes for this project

- Profile content is public by design. Treat fields returned to the public page as public data.
- The browser calls configured Apps Script and GitHub contribution endpoints. Do not add secrets or privileged credentials to client-side JavaScript.
- Share images are composed in the browser. Cross-origin images may be omitted when their host does not permit canvas access; the page should keep the profile-link sharing option available.
- Keep deployment credentials and private configuration out of tracked files. Review changes to URL routing, HTML escaping, Apps Script access, and Worker crawler responses carefully.

We will review reports and respond through the reporting channel. Please allow time for investigation before disclosing an unresolved issue publicly.
