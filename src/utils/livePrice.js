const CLIENT_CACHE_MS = 5 * 60 * 1000; // 5분 호출제한 방지 캐시
const liveCache = new Map();
const inflight = new Map();

export async function fetchLivePrice(itemId) {
  if (!itemId) return null;
  // file:// standalone HTML and static GitHub Pages have no /api backend -> use archived snapshot cleanly
  if (
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' || window.location.hostname.endsWith('github.io'))
  ) {
    return null;
  }

  const now = Date.now();
  const cached = liveCache.get(itemId);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  if (inflight.has(itemId)) {
    return inflight.get(itemId);
  }

  const req = fetch(`/api/live-price/${itemId}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (data && (data.price || data.rank)) {
        liveCache.set(itemId, { data, expiresAt: Date.now() + CLIENT_CACHE_MS });
        return data;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(itemId);
    });

  inflight.set(itemId, req);
  return req;
}
