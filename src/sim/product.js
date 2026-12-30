// A product is a core, a layer around a product, or a crate of products.
// Equal products are the same object, so they can be compared and cached freely.
import { CORES, LAYERS, KINDS } from "../data/parts.js";
import { SCORES, SHOT } from "../data/tuning.js";

const known = new Map();
function intern(id, make) {
  let product = known.get(id);
  if (!product) known.set(id, (product = Object.freeze({ id, ...make() })));
  return product;
}

export const raw = (kind) =>
  intern(kind, () => ({ type: "core", kind, mass: CORES[kind].mass, price: CORES[kind].price, layers: 0 }));

export const wrap = (op, inner) =>
  intern(`${op}(${inner.id})`, () => ({
    type: "layer",
    op,
    inner,
    kind: inner.kind,
    mass: inner.mass,
    price: inner.price * SCORES.wrap,
    layers: inner.layers + 1,
  }));

export const crate = (items) =>
  intern(`[${items.map((item) => item.id).join(",")}]`, () => ({
    type: "crate",
    items: Object.freeze([...items]),
    kind: mostCommon(items),
    mass: items.reduce((sum, item) => sum + item.mass, 0),
    price: items.reduce((sum, item) => sum + item.price, 0) * SCORES.crate,
    layers: 1,
  }));

function mostCommon(items) {
  const count = (kind) => items.filter((item) => item.kind === kind).length;
  return items.reduce((best, item) => (count(item.kind) > count(best) ? item.kind : best), items[0].kind);
}

export const rawCrate = (kinds) => crate(kinds.map(raw));

// Opening a crate that has layers around it wraps each thing inside in them.
export function unpack(product) {
  if (product.type === "crate") return product.items;
  if (product.type === "layer") {
    const inner = unpack(product.inner);
    return inner && inner.map((item) => wrap(product.op, item));
  }
  return null;
}

export function hitDamage(product) {
  const base = SHOT.damage * product.mass;
  if (product.type === "crate") return base * SHOT.carton;
  return base * (1 + SHOT.perLayer * product.layers);
}

export function describe(product, words = 3, packed = false) {
  if (product.type === "core") return CORES[product.kind].name;
  if (product.type === "layer") return adjectives(product, words, packed);
  if (packed) return `${contents(product) || "Assorted"} ${product.items.length}-Pack`;
  const names = [...new Set(product.items.map((item) => describe(item, words + 1, true)))];
  if (names.length === 1) return `${product.items.length}-Pack of ${names[0]}${/-Pack$/.test(names[0]) ? "s" : ""}`;
  return `Assorted ${product.items.length}-Pack`;
}

// What a crate holds, if it's all one thing.
function contents(product) {
  if (product.type === "layer") return contents(product.inner);
  if (product.type === "core") return CORES[product.kind].name;
  const names = new Set(product.items.map(contents));
  return names.size === 1 ? [...names][0] : "";
}

// Repeats are counted, and a long list is cut short: the picture shows the rest.
function adjectives(product, most, packed) {
  const { ops, heart } = peel(product);
  const runs = [];
  for (const op of ops) runs.at(-1)?.op === op ? runs.at(-1).times++ : runs.push({ op, times: 1 });
  const said = runs.map(({ op, times }) => `${["", "", "Double-", "Triple-"][times] ?? "Very "}${LAYERS[op].adjective}`);
  if (said.length > most) said.splice(most - 1, said.length, "Etc.");
  return `${said.join(" ")} ${describe(heart, most, packed)}`;
}

// Layers from the outside in, then what they surround.
export function peel(product) {
  const ops = [];
  while (product.type === "layer") {
    ops.push(product.op);
    product = product.inner;
  }
  return { ops, heart: product };
}

export { KINDS };
