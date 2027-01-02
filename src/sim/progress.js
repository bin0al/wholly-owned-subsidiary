// What one run leaves for the next, as plain data. Nothing here knows where it's kept.
import { PARTS } from "../data/parts.js";
import { STARTS } from "../data/starts.js";
import { BANS } from "../data/tuning.js";

export const VERSION = 2;
const COMPANIES = 3; // one for each size class it could be offered in

export const blankProgress = () => ({
  version: VERSION,
  companies: [], // everyone who was picked, the newest first
  parts: [], // machines that can turn up now, and free parts that come with the rest
  shown: [], // the ones that have
  starts: [], // other machines to begin with
  start: "mower", // the one it was last time
  floor: null, // the first floor of the last run, with the machines taken out
});

// Brings a save from any earlier version up to date, one version at a time. Each step stays as it was written.
const UPDATES = {
  // Only companies were kept. Anyone who has one has been all the way through.
  1: (saved) => ({ ...saved, version: 2, parts: saved.companies.length ? ["sort"] : [], starts: saved.companies.length ? ["edger", "blower"] : [] }),
};

export function open(text) {
  let saved = JSON.parse(text);
  if (!Number.isInteger(saved?.version) || saved.version < 1 || saved.version > VERSION) throw new Error(`A save of version ${saved?.version} can't be read by version ${VERSION}`);
  while (saved.version < VERSION) saved = UPDATES[saved.version](saved);
  return { ...blankProgress(), ...saved };
}

export const keep = (progress, company) => ({ ...progress, companies: [company, ...progress.companies].slice(0, COMPANIES) });

// Parts and starting machines, whichever of them are new.
export function earn(progress, names) {
  const news = names.filter((name) => !progress.parts.includes(name) && !progress.starts.includes(name));
  return [{ ...progress, parts: [...progress.parts, ...news.filter((name) => PARTS[name])], starts: [...progress.starts, ...news.filter((name) => STARTS[name])] }, news];
}

// How many offers can be turned down for good in one run.
export const allowance = ({ parts }) => BANS.first + Math.floor(parts.length / BANS.each);

export const choices = ({ starts }) => Object.keys(STARTS).filter((name) => name === "mower" || starts.includes(name));
