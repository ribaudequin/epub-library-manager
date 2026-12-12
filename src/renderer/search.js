/**
 * Search and filter for the series grid.
 *
 * Plain script, loaded before renderer.js, and a CommonJS module for
 * test/test-search.js — the same shape translations.js uses. Keeping it out of
 * renderer.js means the filter can be tested without a window.
 *
 * The index is built once per series list: rebuilding a lowercase haystack on
 * every keystroke for 300 series × 20 volumes was the old cost.
 */

(function (root) {
  // Accent-free, lowercase, single spaces: "Irmã" and "irma" become the same
  // string, so the keyboard does not have to match the publisher's spelling.
  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function authorsOf(series) {
    if (series.authors && series.authors.length) return series.authors;
    return series.author ? [series.author] : [];
  }

  function buildIndex(series) {
    const index = new Map();
    for (const s of series) {
      index.set(s.id, {
        name: normalize(s.name),
        authors: authorsOf(s).map(normalize),
        volumes: (s.volumes || []).map((v) => ({
          title: v.title || v.name,
          text: normalize(v.title || v.name),
        })),
      });
    }
    return index;
  }

  // A series matches on its folder name, any of its authors, or any volume
  // title. `volumeTitle` is set only when a volume is what matched, so the card
  // can say where the match came from.
  function matchSeries(index, series, query) {
    const q = normalize(query);
    if (!q) return { matched: true };
    const entry = index.get(series.id) || {
      name: normalize(series.name),
      authors: authorsOf(series).map(normalize),
      volumes: (series.volumes || []).map((v) => ({ title: v.title || v.name, text: normalize(v.title || v.name) })),
    };
    if (entry.name.includes(q)) return { matched: true };
    if (entry.authors.some((author) => author.includes(q))) return { matched: true };
    const volume = entry.volumes.find((v) => v.text.includes(q));
    return volume ? { matched: true, volumeTitle: volume.title } : { matched: false };
  }

  /**
   * The grid filter. `FAVORITES` is the sentinel the sort dropdown sets; it
   * lives here so the whole filter has one testable path.
   *
   * @returns {{list: Array, titles: Map<string, string>}} `titles` maps a series
   *   id to the volume title that matched it.
   */
  const FAVORITES = '__fav__';

  function filterSeries(index, series, query) {
    const raw = String(query == null ? '' : query);
    const titles = new Map();
    if (raw === FAVORITES) return { list: series.filter((s) => s.favorite), titles };
    if (!raw.trim()) return { list: [...series], titles };

    const list = series.filter((s) => {
      const result = matchSeries(index, s, raw);
      if (result.matched && result.volumeTitle) titles.set(s.id, result.volumeTitle);
      return result.matched;
    });
    return { list, titles };
  }

  const SearchCore = { normalize, buildIndex, matchSeries, filterSeries, FAVORITES };
  if (typeof module !== 'undefined' && module.exports) module.exports = SearchCore;
  else root.SearchCore = SearchCore;
})(typeof window !== 'undefined' ? window : globalThis);
