// The only source of chance in the rules (mulberry32).
export function createRng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (low, high) => low + next() * (high - low),
    int: (n) => Math.floor(next() * n),
    pick: (list) => list[Math.floor(next() * list.length)],
    weighted(list, weight) {
      let roll = next() * list.reduce((sum, item) => sum + weight(item), 0);
      for (const item of list) if ((roll -= weight(item)) < 0) return item;
      return list[list.length - 1];
    },
  };
}
