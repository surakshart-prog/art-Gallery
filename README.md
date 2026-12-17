# Dailo Art

A responsive gallery website with a Node.js content manager. Homepage copy, page introductions, gallery details, social links, artworks, artists, exhibitions, and shop products are stored together in `data/site.json` and managed from `/admin.html`. Visitors read the current content from the Node API; changes are published as one validated update.

## Run locally

Requires Node.js 20 or newer. Run `npm install` once to install the mail dependency. Before starting the server, set a private `ADMIN_USERNAME` (3–100 characters) and a unique `ADMIN_PASSWORD` of at least 16 characters.

- In PowerShell, run `$env:ADMIN_USERNAME = '<your administrator ID>'; $env:ADMIN_PASSWORD = '<your unique password>'; npm.cmd run dev` to start the local site at <http://localhost:4173>.
- Open <http://localhost:4173/admin.html> to manage the full website locally.
- `npm.cmd run build` creates a Node-ready deployment bundle in `dist/`; it must run through the Node server, not static-only hosting.
- `npm.cmd start` starts the production Node server, using the same environment variable.

Local development binds only to this computer. Admin access requires both the configured administrator ID and password; the server will not start if `ADMIN_USERNAME` is missing or outside 3–100 characters, or if `ADMIN_PASSWORD` is missing or shorter than 16 characters. Admin sessions expire one hour after login. The production server binds to the host-provided `PORT`.

## Deploy on cPanel shared hosting

Use cPanel's **Setup Node.js App** (or **Node.js Selector**) because the admin editor needs the Node API to publish changes. Upload the project files, including `server.mjs`, `scripts/`, `data/site.json`, and `package.json`; the Node app serves the HTML pages and API from the same application. You can use the project root or the complete `dist/` bundle as the application root.

1. Create a Node.js application in cPanel using Node 20 or newer. Set the application root to the uploaded project folder, choose the domain/path, and set the startup file to `server.mjs`.
2. In the app's environment variables, set `NODE_ENV=production`, a private `ADMIN_USERNAME` (3–100 characters), and a unique `ADMIN_PASSWORD` of at least 16 characters. Let cPanel provide `PORT`; do not hardcode it.
3. If the cPanel application URL uses a subdirectory (for example `/gallery`), set `APP_BASE_PATH=/gallery`; leave it unset when the app is mounted at the domain root.
4. Set `CONTENT_FILE` to a writable persistent file outside the public web root, for example `/home/CPANEL_USER/private/dailo/site.json`.
5. Set `UPLOAD_DIR` to a persistent writable folder, for example `/home/CPANEL_USER/private/dailo/uploads`.
6. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and optionally `MAIL_FROM` using the mailbox provider's SMTP settings. Keep SMTP credentials in cPanel environment variables, never in source files.
7. Start or restart the Node application from cPanel. On first run, it copies the starter content from `data/site.json` into `CONTENT_FILE`.

Replace `CPANEL_USER` with the account's actual home-directory name. Keep the password and private paths in cPanel's environment-variable settings, not in source files. Back up `CONTENT_FILE` and `UPLOAD_DIR`; uploaded images are limited to 8 MB and are served through the Node app at `/uploads/...`. The build bundle includes the `uploads/` directory so bundled artwork and gallery images remain available.

All pages keep their existing routes and responsive design. The admin can edit page titles and descriptions, gallery identity, map and social links, homepage content and featured artwork, and add/edit/delete artwork, artist, exhibition, shop, and manually entered review records. Add reviews one by one under **Google reviews** in the admin; the carousel stays hidden until at least one review is published. Under **Homepage → Visitor reviews**, customize its heading and title, enable or disable autoplay, and choose a 3–30 second rotation interval. Visitors can pause autoplay or navigate manually; autoplay pauses on hover, keyboard focus, hidden pages, and reduced-motion preferences. The Google Maps iframe embeds the gallery listing, not an individual review. Images may be uploaded in the admin or referenced by an HTTPS URL or a path inside `assets/`.

The supplied Google Maps embed and reviews link are retained. The collection bag is browser-local. Shop orders, visit requests, general inquiries, and artwork inquiries are delivered through SMTP to the contact address configured under **Gallery details**; visitors also receive an automatic email confirmation. The **ARTWORK INQUIRIES** side tab opens a slide-out form, and each artwork inquiry button prefills it with that work's details. Artwork and exhibition detail views provide item-specific sharing links. SMTP must be configured before email forms can send; payments are still arranged manually with the gallery. Sample artwork and shop data should be replaced with the gallery's real records before launch.
