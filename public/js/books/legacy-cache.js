// Discard the old library snapshots to return localStorage space to preferences.
export function retireLegacyLibraryCache() {
  try { sessionStorage.removeItem('demoActive'); } catch {}
  try {
    for (const key of ['books_list_v1', 'series_list_v1', 'stashes_list_v1']) {
      localStorage.removeItem(key);
    }
  } catch {}
}
