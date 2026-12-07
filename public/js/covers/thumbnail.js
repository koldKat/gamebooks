export function coverThumbnailUrl(url) {
  const match = /^\/covers\/([^/?#]+)([?#].*)?$/.exec(url);
  if (!match) return url;
  let name;
  try { name = decodeURIComponent(match[1]); }
  catch { return url; }
  return !name.startsWith('.') && /^[\p{L}\p{N}_. -]+\.(?:jpe?g|png|webp|gif|avif)$/iu.test(name)
    ? '/cover-thumbs/' + encodeURIComponent(name) + (match[2] || '')
    : url;
}

export function loadCoverThumbnail(url, image, finish) {
  const settle = success => {
    if (image.onload !== loaded) return;
    image.onload = image.onerror = null;
    finish(success);
  };
  const loaded = () => settle(true);
  image.onload = loaded;
  image.onerror = () => settle(false);
  image.decoding = 'async';
  image.src = coverThumbnailUrl(url);
}
