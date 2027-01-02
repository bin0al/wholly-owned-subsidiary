// What one run leaves for the next, as plain data. Nothing here knows where it's kept.
export const VERSION = 1;
const COMPANIES = 3; // one for each size class it could be offered in

export const blankProgress = () => ({ version: VERSION, companies: [] });

// Brings a save from any earlier version up to date, one version at a time. Each step stays as it was written.
const UPDATES = {};

export function open(text) {
  let saved = JSON.parse(text);
  if (!Number.isInteger(saved?.version) || saved.version < 1 || saved.version > VERSION) throw new Error(`A save of version ${saved?.version} can't be read by version ${VERSION}`);
  while (saved.version < VERSION) saved = UPDATES[saved.version](saved);
  return { ...blankProgress(), ...saved };
}

// The newest first.
export const keep = (progress, company) => ({ ...progress, companies: [company, ...progress.companies].slice(0, COMPANIES) });
