# Anish CyberLab

Personal cybersecurity portfolio. Static site (HTML, CSS, vanilla JavaScript).
Hosted on Cloudflare Pages. No backend, database, or paid services.

## Current status: Phase 1 (Foundation + Homepage)

Done: homepage, theme, navigation, footer.
Not built yet: About, Certificates, Projects, Tools, Learning, Contact, 404.
Until those exist, their menu links will show "not found". This is expected.

## Files in Phase 1

```
index.html                          Homepage
README.md                           This guide
css/base.css                        Colors, fonts, variables (edit theme here)
css/layout.css                      Header, nav, hero, footer, page structure
css/components.css                  Buttons, cards, badges, animations
css/responsive.css                  Mobile and tablet rules (always loaded last)
js/main.js                          Mobile menu, active link, animations
assets/images/profile-placeholder.svg   Profile photo placeholder
assets/images/favicon.svg           OPTIONAL. Not linked from any page yet.
```

The site has no favicon link yet. Browsers may show a harmless
`favicon.ico` "not found" message until one is added in a later phase.

## Testing on your computer

Pages use root-relative paths like `/css/base.css`, so **double-clicking
index.html will NOT load the styling**. Use a local server instead.

1. Download or clone the repository to your computer.
2. Open a terminal inside the `anishweb` folder.
3. Run ONE of these:
   - Python: `python -m http.server 8000`
   - Node.js: `npx serve .`
4. Open `http://localhost:8000` in your browser.
5. Press `Ctrl + C` in the terminal to stop the server.

You can also skip local testing and test directly on the Cloudflare
`*.pages.dev` URL after deployment.

## Editing the homepage

Everything you need to replace is highlighted in yellow and starts with
`[PLACEHOLDER: ...]`. Search for `PLACEHOLDER` in `index.html`.

- **Intro text:** hero section, inside `hero-lead`.
- **Profile photo:** upload your photo to `assets/images/` (for example
  `profile.jpg`), then change the `src` and `alt` of the image in `index.html`.
- **LinkedIn and email:** footer, "Connect" list.
- **Theme colors:** variables at the top of `css/base.css`.

When you replace a placeholder, delete the `<span class="placeholder">` tags
around it so the yellow styling disappears.

## Rules for this project

- No fake certificates, projects, or personal details.
- Tools are for education and legitimate use only.
- No API keys or secrets in this repository.

## Coming next

Phase 2: About, Contact, 404 pages.
