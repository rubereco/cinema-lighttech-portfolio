# Tarek Recolons portfolio

Static portfolio for Cloudflare Pages, with a Decap CMS editor at `/admin/`. The content store remains JSON. No database service is required.

## How an admin edit reaches the site

1. Decap CMS uses GitHub sign-in through the OAuth Worker configured in `admin/config.yml`.
2. An editor changes a JSON file and publishes it through the configured editorial workflow. This commits the change to GitHub.
3. Cloudflare Pages runs `npm run build`. `scripts/build.js` combines `data/films/*.json` into `data/films.json` and `data/people/*.json` into `data/people.json`. `scripts/seo.mjs` refreshes the film fallback, structured data, page metadata, and initial About/legal copy from the translation file.
4. Once Pages deploys the new build, the public JavaScript fetches those JSON files. Visitors see the change on the next page load.

For Cloudflare preview deployments, the build points the preview admin at `CF_PAGES_BRANCH`. Its edits read and publish against that branch. The production admin continues to use `main`, so preview translations are visible in the editor before the PR is merged.

This is deployment-based publishing. Admin edits do not update an already open visitor tab immediately.

## Content map

| Content | Admin collection | Source file | Public reader |
| --- | --- | --- | --- |
| Film, role, trailer | Películas | `data/films/<id>.json` | `assets/js/main.js`, `assets/js/film-modal.js` via `data/films.json` |
| Carousel order and visibility | Ordenar películas | `data/film-order.json` | Build generates `displayOrder` in `data/films.json` |
| Partner people | Personas | `data/people/<id>.json` | `assets/js/partners.js` via `data/people.json` |
| Companies | Empresas | `data/companies.json` | `assets/js/partners.js` |
| Contact links and legal email | Sitio | `data/site.json` | `assets/js/site-content.js` on both pages |
| Hero and About photos | Hero carrusel | `data/hero.json` | `assets/js/hero-carousel.js`, `assets/js/about-carousel.js` |
| English/Spanish copy | Traducciones | `data/i18n.json` | `assets/js/i18n.js` on the home and legal pages |

Film records are independent. They store Tarek's role and an optional trailer URL. Publish a new film with a poster, wait for deployment, then open **Ordenar películas → Trabajo seleccionado**. Drag it from Ocultas into position or use the buttons. Save and publish the order. The editor loads the deployed film catalog and saves only the ordered IDs of visible films. Unlisted films stay hidden. Deleted IDs are ignored by the build and can be removed in the editor.

YouTube and Vimeo trailers play inside the film modal. Other HTTPS trailer links open at the provider's site. Browsers generally require muted autoplay, so visitors can unmute in the player. A film without a trailer shows its poster.

On phones the hero shows only its large photos. Every small hero photo also appears in About, so a single admin edit updates both carousels. About uses a rotating photo ring on mobile and a dot-controlled slider beside the text on desktop.

## Local work

- Run `npm run build` after changing film or person source files. Configure Cloudflare Pages to run `npm run build` and publish the repository root, where `index.html` lives.
- Serve the repository over HTTP to preview it. Opening `index.html` as a local file cannot fetch the JSON data.
- Keep IDs equal to JSON filenames. Store translated English and Spanish text together as entries in `data/i18n.json`. Use `data-i18n` for plain text and `data-i18n-html` for the About and legal HTML blocks.
- Each translation has an `editorLabel` used only for the Spanish admin list. The hidden `key` links the text to the site; editors change the `en` and `es` values.
- Partner people use reusable role and link phrases from `data/i18n.json`. Their selected sections and link type generate a short description in each language; the Decap person editor previews every selected section.
- OAuth Worker setup is in `admin/SETUP.md`. Secrets belong in Cloudflare Worker secrets, not the repository.

The circular brand mark is available as transparent SVGs in `assets/images/logo-black.svg` and `assets/images/logo-white.svg`. The matching `logo-black-recalone.svg` and `logo-white-recalone.svg` add the RecAlone wordmark below it, with the Anton font embedded for portability. The navbar uses the white mark-only version; `assets/images/favicon.svg` puts it on a dark square for browser tabs.

Three additional client wordmark options are available in black and white: `recalone-rajdhani` (technical), `recalone-space-grotesk` (modern), and `recalone-dm-serif` (editorial). Their lettering is converted to SVG paths. The new fonts come from the [Google Fonts repository](https://github.com/google/fonts) under open-source font licenses.
