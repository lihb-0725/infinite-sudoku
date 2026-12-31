// The part of a player's data that belongs to the account, and how two copies are combined.
export const fresh = () => ({ points: 0, stars: 0, liked: false, level: [1, 1, 1], cleared: [0, 0, 0], best: [0, 0, 0], save: null });

export const pick = (d) => ({ points: d.points, stars: d.stars, liked: d.liked, level: d.level, cleared: d.cleared, best: d.best, save: d.save });

/** Keeps the further progress of each difficulty, so playing on two devices never loses a level. */
export function merge(a, b) {
  const each = (k, fn) => [0, 1, 2].map((d) => fn(a[k][d], b[k][d]));
  const level = each('level', Math.max);
  const cleared = each('cleared', Math.max);
  const valid = [a.save, b.save].filter((s) => s && s.level === level[s.diff]);
  return {
    level,
    cleared,
    best: each('best', (x, y) => (x && y ? Math.min(x, y) : x || y)),
    points: cleared.reduce((sum, n, d) => sum + n * (d + 1), 0),
    stars: Math.max(a.stars, b.stars),
    liked: a.liked || b.liked,
    save: valid.sort((x, y) => y.at - x.at)[0] || null,
  };
}
