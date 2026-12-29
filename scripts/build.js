#!/usr/bin/env node
"use strict";

// Decap edits one JSON file per film/person. The public site consumes the
// compact aggregates generated here during the Cloudflare Pages build.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const personDescription = require("../assets/js/person-description.js");

// A Pages deployment must edit the JSON from its own branch. Keep main as the
// source default for local builds, then select the deployed branch here.
const pagesBranch = process.env.CF_PAGES_BRANCH;
if (pagesBranch) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(pagesBranch) || pagesBranch.includes("..")) {
    throw new Error(`Invalid Cloudflare Pages branch: ${pagesBranch}`);
  }
  const configPath = path.join(root, "admin", "config.yml");
  const config = fs.readFileSync(configPath, "utf8");
  const backendBranch = /^  branch: [^\r\n]+\r?$/gm;
  if ([...config.matchAll(backendBranch)].length !== 1) {
    throw new Error("Expected one backend branch in admin/config.yml");
  }
  fs.writeFileSync(configPath, config.replace(backendBranch, `  branch: ${pagesBranch}`));
  console.log(`  admin backend: ${pagesBranch}`);
}

const translationEntries = JSON.parse(fs.readFileSync(path.join(root, "data", "i18n.json"), "utf8")).entries;
const translationKeys = new Set();
const editorLabels = new Set();
for (const entry of translationEntries) {
  if (!entry.key || !entry.en || !entry.es || translationKeys.has(entry.key)) {
    throw new Error(`Invalid or duplicate translation key: ${entry.key}`);
  }
  if (!entry.editorLabel || editorLabels.has(entry.editorLabel)) {
    throw new Error(`Missing or duplicate translation editor label: ${entry.key}`);
  }
  translationKeys.add(entry.key);
  editorLabels.add(entry.editorLabel);
}
for (const page of ["index.html", "legal.html"]) {
  const html = fs.readFileSync(path.join(root, page), "utf8");
  for (const match of html.matchAll(/data-i18n(?:-html)?="([^"]+)"|data-i18n-attr="([^"]+)"/g)) {
    const keys = match[1] ? [match[1]] : match[2].split(";").map(part => part.split(":")[1]);
    for (const key of keys) {
      if (!translationKeys.has(key)) throw new Error(`${page}: missing translation ${key}`);
    }
  }
}
for (const key of [
  "film.watchTrailer", "film.trailerTitle", "film.posterAlt", "about.photoPosition", "about.photoFallbackAlt",
  "partners.website", "partners.empty", "partners.logosLabel",
  "partners.showAll", "partners.showCarousel",
  "partners.count.partner_one", "partners.count.partner_other",
  ...["direction", "cinematography", "lighting", "sound", "production", "other"].map(id => `partners.section.${id}`),
  ...personDescription.categories.map(id => `people.role.${id}`),
  ...personDescription.linkTypes.map(id => `people.link.${id}`),
]) {
  if (!translationKeys.has(key)) throw new Error(`Missing translation ${key}`);
}

function readCollection(name) {
  const dir = path.join(root, "data", name);
  return fs.readdirSync(dir)
    .filter(file => file.endsWith(".json"))
    .map(file => {
      const item = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id || "") || file !== `${item.id}.json`) {
        throw new Error(`${name}/${file}: id must use lowercase letters, numbers and hyphens and match its filename`);
      }
      return item;
    });
}

function writeAggregate(name, items) {
  fs.writeFileSync(
    path.join(root, "data", `${name}.json`),
    JSON.stringify({ [name]: items }, null, 2) + "\n"
  );
  console.log(`  ${name}: ${items.length} entries`);
}

function checkImage(owner, image) {
  if (!image) return;
  const file = image.split(/[?#]/, 1)[0].replace(/^\/+/, "");
  if (!/\.(webp|png|jpe?g|svg|avif|gif)$/i.test(file)) {
    throw new Error(`${owner}: unsupported web image format: ${image}`);
  }
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`${owner}: image file does not exist: ${image}`);
  }
}

const { companies } = JSON.parse(fs.readFileSync(path.join(root, "data/companies.json"), "utf8"));
for (const company of companies) checkImage(company.id, company.logo);

const films = readCollection("films");
const ids = new Set();
// Keep the public data format stable while editors maintain just one ordered list.
const { visible } = JSON.parse(fs.readFileSync(path.join(root, "data/film-order.json"), "utf8"));
if (!Array.isArray(visible) || visible.some(id => typeof id !== "string" || !id) ||
    new Set(visible).size !== visible.length) {
  throw new Error("film-order.json: expected a list of unique film IDs");
}
// Deleted films may still be listed until the editor next removes them.
const ranks = new Map(visible.map((id, index) => [id, visible.length - index]));
for (const film of films) {
  if (ids.has(film.id)) throw new Error(`Duplicate film id: ${film.id}`);
  ids.add(film.id);
  delete film.displayOrder;
  if (ranks.has(film.id)) {
    // Keep displayOrder before trailerUrl in the serialized public catalog.
    const { trailerUrl } = film;
    delete film.trailerUrl;
    film.displayOrder = ranks.get(film.id);
    if (trailerUrl !== undefined) film.trailerUrl = trailerUrl;
  }
  if (!film.title || !Number.isInteger(film.year)) {
    throw new Error(`${film.id}: title and year are required`);
  }
  if (film.displayOrder != null && !film.poster) {
    throw new Error(`${film.id}: a visible film needs a poster`);
  }
  checkImage(film.id, film.poster);
  if (film.trailerUrl) {
    const url = new URL(film.trailerUrl);
    if (url.protocol !== "https:") throw new Error(`${film.id}: trailer URL must use HTTPS`);
  }
  if (!translationKeys.has(`roles.${film.role}`) || !translationKeys.has(`filmType.${film.type}`)) {
    throw new Error(`${film.id}: missing role or type translation`);
  }
}
films.sort((a, b) =>
  (b.displayOrder ?? 0) - (a.displayOrder ?? 0) ||
  (b.year ?? 0) - (a.year ?? 0) ||
  a.id.localeCompare(b.id)
);
writeAggregate("films", films);

const heroPhotos = JSON.parse(fs.readFileSync(path.join(root, "data", "hero.json"), "utf8")).items || [];
const photoIds = new Set();
for (const photo of heroPhotos) {
  if (!photo.id || !photo.file || !["big", "small"].includes(photo.size) || photoIds.has(photo.id)) {
    throw new Error(`Invalid or duplicate hero photo: ${photo.id}`);
  }
  checkImage(photo.id, photo.file);
  photoIds.add(photo.id);
}
if (!heroPhotos.some(photo => photo.size === "big") || !heroPhotos.some(photo => photo.size === "small")) {
  throw new Error("Hero needs a large photo; About needs a small photo");
}

const people = readCollection("people");
for (const person of people) {
  checkImage(person.id, person.portrait);
  if (!person.name) throw new Error(`${person.id}: name is required`);
  if (person.linkType && !personDescription.linkTypes.includes(person.linkType)) {
    throw new Error(`${person.id}: invalid link type ${person.linkType}`);
  }
}
people.sort((a, b) => a.name.localeCompare(b.name));
writeAggregate("people", people);
