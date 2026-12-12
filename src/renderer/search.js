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
  // The sort dropdown's sentinel for "favourites only".
  const FAVORITES = '__fav__';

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

  function buildIndex(series) {
    const index = new Map();
    for (const s of series) {
      index.set(s.id, {
        name: normalize(s.name),
        authors: (s.authors || []).map(normalize),
        volumes: (s.volumes || []).map((v) => ({
          title: v.title || v.name,
          text: normalize(v.title || v.name),
        })),
      });
    }
    return index;
  }

  /**
   * The grid filter: a series matches on its folder name, any of its authors or
   * any volume title.
   *
   * @returns {{list: Array, titles: Map<string, string>}} `titles` maps a series
   *   id to the volume title that matched it, so a card can say where the hit
   *   came from.
   */
  function filterSeries(index, series, query) {
    const raw = String(query == null ? '' : query);
    const titles = new Map();
    if (raw === FAVORITES) return { list: series.filter((s) => s.favorite), titles };

    const q = normalize(raw);
    if (!q) return { list: [...series], titles };

    // The index is built from this same list, so every id has an entry.
    const list = series.filter((s) => {
      const entry = index.get(s.id);
      if (!entry) return false;
      if (entry.name.includes(q)) return true;
      if (entry.authors.some((author) => author.includes(q))) return true;
      const volume = entry.volumes.find((v) => v.text.includes(q));
      if (!volume) return false;
      titles.set(s.id, volume.title);
      return true;
    });
    return { list, titles };
  }

  const SearchCore = { normalize, buildIndex, filterSeries };
  if (typeof module !== 'undefined' && module.exports) module.exports = SearchCore;
  else root.SearchCore = SearchCore;
})(typeof window !== 'undefined' ? window : globalThis);
