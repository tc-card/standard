# TC Cards Standard

Standard is the public profile-card site for `my.tccards.tn`. It uses static HTML, CSS, and JavaScript with a Google Apps Script backend and Google Sheets data. `profile/code.gs` includes public profile lookup and Standard signup/analytics handlers; account editing is handled by the separate Editor project.

## Request and data flow

1. `index.html` and the deployed host routes deliver a profile request to `profile/index.html`.
2. `profile/main.js` reads the profile link or ID and requests it from the Apps Script deployment configured in the file. The `profile/worker.js` Worker separately handles crawler requests and profile metadata.
3. `profile/code.gs` reads the configured spreadsheet's `Form` sheet. It finds rows by exact `Link` or `ID` match and returns public row data as JSON. Standard profile lookups are cached for 60 seconds.
4. `main.js` maps profile fields and calls `renderer.js`; `style.css` renders the card. `popup.js` supports popup interactions. Browser features include contact/vCard actions, sharing, and optional developer widgets.
5. When enabled in `DevMode`, the page may request GitHub contribution data from the public contributions API and analytics summaries from the Standard Apps Script endpoint. Browser analytics events are sent to the backend, which stores rows in the `Analytics` sheet.

The root `profile/code.gs` supports more than public lookup: its GET router also has signup and utility branches, and POST handles signup and analytics events. Protect deployment configuration and avoid describing the entire endpoint as read-only.

## Project structure

| Path | Responsibility |
| --- | --- |
| `index.html` | Root profile route |
| `profile/index.html` | Public page shell |
| `profile/main.js` | Profile loading, widgets, analytics, sharing |
| `profile/renderer.js` | Profile templates and widget markup |
| `profile/popup.js` | Contact, alert, and share popup behavior |
| `profile/style.css` | Card and widget styling |
| `profile/code.gs` | Apps Script profile, signup, and analytics endpoints |
| `profile/worker.js` | Cloudflare profile routing and crawler metadata |
| `.github/workflows/static.yml` | Static-site publishing workflow |

## Data contract and connected projects

Standard has its own spreadsheet, selected by the ID in `profile/code.gs`. The checked-in backend creates or verifies two tabs: `Form` stores profile/signup rows and public card fields; `Analytics` stores timestamped visitor and interaction events with analytics ID, event type, and details. Profile lookup reads `Form` by exact `Link` or `ID`. The Editor's Standard analytics reader also checks an optional `Analytics Summary` tab for weekly rollups, but the Standard code in this folder does not create or populate that tab. `DevMode` controls widget options; analytics summaries are returned only when analytics is enabled for the profile.

The separate Editor authenticates by email and routes a session to a plan spreadsheet. Its Standard spreadsheet ID matches the one configured in `code.gs`. After the Editor writes supported profile fields to `Form`, Standard's public viewer can read them. The signup and editor front ends do not call this viewer; the spreadsheet and its columns are their integration contract. Basic uses separate public and editor deployments.

## Deployment

The static site is published by GitHub Actions. The Apps Script and Cloudflare Worker are deployed separately. `profile/main.js` and `profile/worker.js` each contain profile-backend deployment references; keep them aligned with the intended Apps Script deployment. The script's configured spreadsheet ID, sheet names, headers, and the Editor's Standard spreadsheet target must also agree.

This is a static project with no local build step. Preview over HTTP because the frontend uses modules. Before release, verify link and ID lookup, one enabled and one disabled `DevMode` profile, analytics event/summary behavior, and Worker metadata through the deployed domain.

## License

See [LICENSE](LICENSE).
