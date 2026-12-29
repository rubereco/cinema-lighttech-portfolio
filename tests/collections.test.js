const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function records(folder) {
  const dir = path.join(__dirname, "..", "data", folder);
  return fs.readdirSync(dir).filter(name => name.endsWith(".json"))
    .map(name => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")));
}

test("people.json matches all current collaborator records including link types", () => {
  const expected = records("people").sort((a, b) => a.name.localeCompare(b.name));
  assert.deepEqual(require("../data/people.json").people, expected);
});

test("the public carousel follows the CMS order and excludes unlisted films", () => {
  const ids = new Set(records("films").map(film => film.id));
  const { visible } = require("../data/film-order.json");
  const { films } = require("../data/films.json");
  assert.deepEqual(films.map(film => film.id).sort(), [...ids].sort());
  const carousel = films.filter(film => film.poster && film.displayOrder != null);
  assert.deepEqual(carousel.map(film => film.id), visible.filter(id => ids.has(id)));
});
