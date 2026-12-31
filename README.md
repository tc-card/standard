# TC Standard — Public Profile Cards

This project serves public Total Connect profiles on `my.tccards.tn`. It is a static HTML, CSS, and JavaScript site. Profile data is loaded from the configured Google Apps Script endpoint and rendered in the visitor’s browser.

## Request and render flow

1. The root `index.html` routes profile URLs to `profile/`.
2. `profile/main.js` resolves the profile link or ID and requests its record from Apps Script.
3. `profile/profile.gs` reads the matching row from the configured sheet and returns public profile fields.
4. `profile/renderer.js` builds the card template and optional developer widgets. Widget order and placement use the saved `DevMode` settings.
5. `profile/worker.js` handles profile routes and crawler-facing metadata. The static site is published through GitHub Actions; the Worker is deployed separately.

The separate Total Connect application creates and edits records. Its form submission code is not included here.

## Public features

- Profile templates, contact links, vCard saving, and contact-detail popups.
- Share panel with link sharing/copying and a locally composed PNG preview based on the profile image, name, and link count. The browser can share the PNG and URL together when file sharing is supported; otherwise the PNG can be downloaded and the URL shared separately.
- Optional developer widgets: a GitHub contribution calendar fetched from the public contributions API and profile analytics fetched from the configured Apps Script endpoint. These widgets render only when enabled in the profile’s `DevMode` data.
- Profile-specific page and social-preview metadata supplied by the Worker.

The share image is generated in the browser. Cross-origin photos or backgrounds that do not allow canvas access may be omitted from that image; the profile link remains shareable.

## Project structure

```text
standard/
├── .github/workflows/static.yml   # Static site deployment workflow
├── profile/
│   ├── index.html                 # Public profile page shell
│   ├── main.js                    # Profile loading, widgets, sharing, and interactions
│   ├── renderer.js                # Profile templates and developer widget markup
│   ├── style.css                  # Profile and widget styles
│   ├── popup.js                   # Contact, alert, and share popup behavior
│   ├── profile.gs                 # Apps Script profile read endpoint
│   └── worker.js                  # Profile routing and crawler metadata
├── index.html                     # Root profile route
├── 404.html
├── 504.html
└── _redirects
```

## Deployment and configuration

GitHub Actions publishes the static files. The Cloudflare Worker runs separately and needs the intended profile-domain routes. The Apps Script endpoint and sheet configuration live in the Standard profile backend; deployment credentials and production secrets should stay outside committed public files.

## License

See [LICENSE](LICENSE).

## Contact

- Website: [tccards.tn](https://www.tccards.tn)
- Live demo: [my.tccards.tn/@random](https://my.tccards.tn/@random)
