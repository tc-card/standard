---
title: TC Cards Standard profile system
summary: How Standard loads public profiles, renders optional widgets, records analytics, and shares data with the Editor.
date: 2026-10-01
tags: [TC Cards, Profiles, Analytics, Google Apps Script]
---

## What Standard does

Standard serves public profile cards at `my.tccards.tn`. Its frontend is static HTML, CSS, and JavaScript. A Google Apps Script web app reads profile rows from a Google Sheet, while a Cloudflare Worker supplies crawler-facing metadata. The separate Editor is the authenticated profile-update interface.

## Profile request path

1. Host routing delivers the requested profile URL to `profile/index.html`.
2. `profile/main.js` resolves the username or ID and calls the Apps Script `/exec` URL. Username lookup uses `link`; ID lookup uses `id`.
3. `profile/code.gs` reads the configured `Form` sheet and returns the matching row as `{status:"success", data:{…}}`. Matching uses the `Link` or `ID` header and exact value. Successful profile rows are cached for 60 seconds.
4. `main.js` maps fields and renders the card through `renderer.js`; `style.css` provides its layout and `popup.js` handles popup interactions.
5. `profile/worker.js` handles crawler requests separately. It fetches profile data and can return a page with profile-specific title, description, and image metadata. The Worker has its own deployment and routes.

## Spreadsheet tabs, widgets, and analytics

Standard has its own spreadsheet, selected by the ID in `profile/code.gs`. The checked-in Standard backend creates or verifies two tabs:

| Tab | What it stores and how it is used |
| --- | --- |
| `Form` | Profile and signup rows. It includes identity, public card fields, status, analytics ID, and `DevMode`. Public profile lookup matches the `Link` or `ID` value here. |
| `Analytics` | Visitor and interaction event rows with timestamp, analytics ID, event type, and details. The Standard backend appends events here and reads them to build eligible profile summaries. |

The Editor's Standard analytics reader also checks for an optional `Analytics Summary` tab. If present, it reads weekly rollups from that tab so the Editor can preserve older analytics history alongside raw events. The Standard code in this repository does not create or populate that optional tab.

`DevMode` is profile data interpreted by `main.js`. When enabled, it can request GitHub contributions from `github-contributions-api.jogruber.de` and request a summary from the Standard Apps Script analytics endpoint. The browser sends analytics events to that endpoint; `code.gs` validates the event type and writes events to `Analytics`. Summary access checks the profile's `DevMode` enabled and analytics-enabled settings. Widgets therefore depend on the row configuration, endpoint deployment, and required sheets, not just markup.

## How Standard communicates with Editor

Editor uses OTP authentication and a session token, then writes profile edits to a plan-specific `Form` sheet through its Apps Script endpoint. The Standard spreadsheet ID declared in `profile/code.gs` matches the Standard ID in Editor's `auth.gs`. The public profile page does not call Editor. Both systems meet at the same profile row: fields such as name, tagline, phone, address, social links, style, picture URL, and `DevMode` are read by Standard after Editor updates them. The Standard signup and analytics APIs are also in `code.gs`; those routes are distinct from Editor's update API.

## Files and deployment

- `profile/main.js`: profile lookup, field mapping, widgets, tracking, and sharing.
- `profile/code.gs`: profile lookup, signup, analytics event and summary handling, and sheet helpers.
- `profile/renderer.js`, `profile/popup.js`, `profile/style.css`: card and interaction UI.
- `profile/worker.js`: crawler metadata and profile routing.
- `.github/workflows/static.yml`: publishes the static files.

Static files publish through GitHub Actions. Deploy Apps Script and Cloudflare Worker separately. Keep the Apps Script deployment references in `main.js` and `worker.js` aligned with the intended backend. Confirm its spreadsheet ID and the Editor's Standard target remain consistent.

For a release, verify link and ID lookup, check profile output and social metadata, confirm widgets follow `DevMode`, and check analytics events and summaries in the deployed environment. Preview locally over HTTP; the frontend uses JavaScript modules and has no build step.
