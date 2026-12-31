// Reciprocal Rank Fusion (RRF). Each search method returns its own ordered
// list. Their raw scores are on different scales, so only the POSITION is
// used: score = sum of weight / (K + position).
export const RRF_K = 60;
export const WEIGHTS = { keyword: 1.2, fuzzy: 0.8, semantic: 1.0 };

/** lists: { keyword: [{id, score}], ... } best first. */
export function fuse(lists) {
  const merged = new Map();
  for (const [method, results] of Object.entries(lists)) {
    results.forEach(({ id, score }, index) => {
      const entry = merged.get(id) ?? { id, score: 0, matches: {} };
      entry.score += WEIGHTS[method] / (RRF_K + index + 1);
      entry.matches[method] = { rank: index + 1, score: Number(score.toFixed(3)) };
      merged.set(id, entry);
    });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score);
}
