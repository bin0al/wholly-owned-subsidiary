// Keeps progress in the browser, so closing the page between runs loses nothing.
import { blankProgress, open } from "./sim/progress.js";

const NAME = "wholly-owned-subsidiary/progress";

export function load() {
  let text = null;
  try {
    text = localStorage.getItem(NAME);
    return text ? open(text) : blankProgress();
  } catch (error) {
    console.warn("The saved progress couldn't be read, so this starts without it.", error.message);
    // It may be from a newer version, so it's put aside and not written over.
    try {
      if (text) localStorage.setItem(`${NAME}/unread`, text);
    } catch {}
    return blankProgress();
  }
}

export function save(progress) {
  try {
    localStorage.setItem(NAME, JSON.stringify(progress));
  } catch (error) {
    console.warn("Progress couldn't be saved.", error.message);
  }
}
