// The other cards on the last level-up screen. Whoever isn't picked is for sale afterwards, as a `part`.
// `pull` is how interesting each one is to whoever is choosing: how much of the time, how much more at its best moment, and how often that comes
// round, in seconds. What you turn out is measured on the same scale, where 1 is your factory with all it can eat.
export const RIVALS = {
  moon: { name: "The Moon", part: "spin", does: "Lifts the sea twice a day and puts it back. Has never been serviced.", pull: { least: 0.4, most: 0.76, every: 6.5 } },
  winter: { name: "Winter", part: "winter", does: "Freezes everything outside for a quarter of the year. Wears off by itself.", pull: { least: 0.44, most: 0.7, every: 7.5 } },
  gravity: { name: "Gravity", part: "pull", does: "Homes in on everything at once. Cannot be switched off or returned.", pull: { least: 0.48, most: 0.6, every: 4 } },
  coast: { name: "A Coastline", part: "twin", does: "Splits into smaller coastlines whenever it is looked at closely.", pull: { least: 0.42, most: 0.74, every: 5.5 } },
  tuesday: { name: "Tuesday", part: "back", does: "Comes round every seven days. Everyone inside it keeps working.", pull: { least: 0.38, most: 0.8, every: 7 } },
};

// From 0 to 1 and back, with the moment worth watching in the middle.
export const swing = ({ pull }, seconds) => (1 - Math.cos((seconds / pull.every) * Math.PI * 2)) / 2;
export const allure = (rival, seconds) => rival.pull.least + (rival.pull.most - rival.pull.least) * swing(rival, seconds) ** 2;
