/**
 * Universal Image URL Resolver for Bible Games
 * Supports Google Drive, Dropbox, OneDrive, Imgur, Google Images redirect,
 * Pinterest, Facebook, and arbitrary web pages (via og:image fallback + no-referrer).
 */
(function (global) {
  'use strict';

  const resolvedCache = new Map();
  const pendingLookups = new Map();

  function cleanInputUrl(rawUrl) {
    let url = String(rawUrl || '').trim();
    if (!url) return '';
    if (/^(data:|blob:|\/)/i.test(url)) return url;
    if (/^\/\//.test(url)) return 'https:' + url;
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$)/.test(url)) {
      url = 'https://' + url;
    }
    return url;
  }

  function unwrapRedirectUrl(url) {
    try {
      const parsed = new URL(url);
      // Google Images search link: https://www.google.com/imgres?imgurl=...
      if (parsed.hostname.includes('google.') && parsed.pathname === '/imgres') {
        const imgurl = parsed.searchParams.get('imgurl');
        if (imgurl) return imgurl;
      }
      // Facebook outbound redirect: https://l.facebook.com/l.php?u=...
      if (parsed.hostname.endsWith('facebook.com') && parsed.pathname === '/l.php') {
        const u = parsed.searchParams.get('u');
        if (u) return u;
      }
    } catch (_) {}
    return url;
  }

  function extractGoogleDriveFileId(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return null;
    const match = url.match(
      /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=|thumbnail\?(?:[^#]*&)?id=)|drive\.usercontent\.google\.com\/download\?(?:[^#]*&)?id=)([a-zA-Z0-9_-]{10,})/
    );
    return match ? match[1] : null;
  }

  function normalizeImageUrl(rawUrl) {
    let url = cleanInputUrl(rawUrl);
    if (!url || /^(data:|blob:)/i.test(url)) return url;

    url = unwrapRedirectUrl(url);

    // 1. Google Drive
    const driveId = extractGoogleDriveFileId(url);
    if (driveId) {
      return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`;
    }

    // 2. Dropbox
    try {
      const parsed = new URL(url);
      if (parsed.hostname.includes('dropbox.com')) {
        parsed.searchParams.delete('dl');
        parsed.searchParams.set('raw', '1');
        return parsed.toString();
      }

      // 3. OneDrive direct download hint
      if (parsed.hostname.includes('onedrive.live.com') && parsed.pathname.includes('/redir')) {
        return url.replace('/redir?', '/download?');
      }

      // 4. Imgur page link -> direct i.imgur.com
      if (
        (parsed.hostname === 'imgur.com' || parsed.hostname === 'www.imgur.com') &&
        !/\.(jpe?g|png|gif|webp)$/i.test(parsed.pathname)
      ) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        const last = parts[parts.length - 1];
        if (last && parts[0] !== 'a') {
          return `https://i.imgur.com/${last}.jpg`;
        }
      }
    } catch (_) {}

    return url;
  }

  function buildCandidateUrls(rawUrl) {
    const cleaned = unwrapRedirectUrl(cleanInputUrl(rawUrl));
    if (!cleaned) return [];
    if (/^(data:|blob:)/i.test(cleaned)) return [cleaned];

    const candidates = [];
    const primary = normalizeImageUrl(cleaned);
    if (primary) candidates.push(primary);

    const driveId = extractGoogleDriveFileId(cleaned);
    if (driveId) {
      candidates.push(`https://lh3.googleusercontent.com/d/${driveId}`);
      candidates.push(`https://drive.google.com/uc?export=view&id=${driveId}`);
    }

    if (primary.includes('i.imgur.com/') && primary.endsWith('.jpg')) {
      candidates.push(primary.replace(/\.jpg$/, '.png'));
    }

    if (cleaned !== primary) {
      candidates.push(cleaned);
    }

    // Remove duplicates while preserving order
    return [...new Set(candidates)];
  }

  async function extractImageFromWebPage(pageUrl) {
    if (!/^https?:\/\//i.test(pageUrl)) return null;
    if (resolvedCache.has(pageUrl)) return resolvedCache.get(pageUrl);
    if (pendingLookups.has(pageUrl)) return pendingLookups.get(pageUrl);

    const promise = (async () => {
      try {
        const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(pageUrl)}`;
        const res = await fetch(apiUrl, { mode: 'cors' });
        if (!res.ok) return null;
        const json = await res.json();
        const extracted = json && json.data && json.data.image && json.data.image.url;
        if (extracted) {
          resolvedCache.set(pageUrl, extracted);
          return extracted;
        }
      } catch (_) {}
      return null;
    })();

    pendingLookups.set(pageUrl, promise);
    const result = await promise;
    pendingLookups.delete(pageUrl);
    return result;
  }

  function setImageWithUniversalFallback(imgEl, rawUrl, options) {
    if (!imgEl) return;
    const opts = options || {};
    const onSuccess = opts.onSuccess;
    const onError = opts.onError;

    const cleaned = unwrapRedirectUrl(cleanInputUrl(rawUrl));
    if (!cleaned) {
      imgEl.removeAttribute('src');
      if (typeof onError === 'function') onError();
      return;
    }

    imgEl.referrerPolicy = 'no-referrer';
    const requestToken = String(Date.now()) + '_' + Math.random();
    imgEl.dataset.imgResolveToken = requestToken;

    const cached = resolvedCache.get(cleaned);
    const candidates = cached ? [cached, ...buildCandidateUrls(cleaned)] : buildCandidateUrls(cleaned);
    let idx = 0;
    let triedWebExtraction = false;
    let triedWsrvProxy = false;

    const handleLoad = () => {
      if (imgEl.dataset.imgResolveToken !== requestToken) return;
      if (imgEl.src && !imgEl.src.startsWith('data:')) {
        resolvedCache.set(cleaned, imgEl.src);
      }
      if (typeof onSuccess === 'function') onSuccess(imgEl.src);
    };

    const handleError = async () => {
      if (imgEl.dataset.imgResolveToken !== requestToken) return;

      idx += 1;
      if (idx < candidates.length) {
        imgEl.src = candidates[idx];
        return;
      }

      // If direct candidates failed, try extracting og:image from web page (Pinterest, Facebook, articles...)
      if (!triedWebExtraction && /^https?:\/\//i.test(cleaned)) {
        triedWebExtraction = true;
        const extractedUrl = await extractImageFromWebPage(cleaned);
        if (imgEl.dataset.imgResolveToken !== requestToken) return;
        if (extractedUrl && !candidates.includes(extractedUrl)) {
          candidates.push(extractedUrl);
          imgEl.src = extractedUrl;
          return;
        }
      }

      // Final fallback via public image proxy wsrv.nl (helps with strict hotlink/CORS or exotic formats)
      if (!triedWsrvProxy && /^https?:\/\//i.test(cleaned)) {
        triedWsrvProxy = true;
        const targetForProxy = candidates[candidates.length - 1] || cleaned;
        if (!targetForProxy.includes('wsrv.nl')) {
          imgEl.src = `https://wsrv.nl/?url=${encodeURIComponent(targetForProxy)}`;
          return;
        }
      }

      if (typeof onError === 'function') onError();
    };

    imgEl.onload = handleLoad;
    imgEl.onerror = handleError;
    imgEl.src = candidates[0];
  }

  function resolveImageUrlForBackground(rawUrl, callback) {
    const cleaned = unwrapRedirectUrl(cleanInputUrl(rawUrl));
    if (!cleaned) {
      callback('');
      return;
    }
    if (/^(data:|blob:)/i.test(cleaned)) {
      callback(cleaned);
      return;
    }
    if (resolvedCache.has(cleaned)) {
      callback(resolvedCache.get(cleaned));
      return;
    }

    const probe = new Image();
    setImageWithUniversalFallback(probe, cleaned, {
      onSuccess: (finalUrl) => callback(finalUrl || normalizeImageUrl(cleaned)),
      onError: () => callback(normalizeImageUrl(cleaned)),
    });
  }

  global.ImageUrlHelper = {
    extractGoogleDriveFileId,
    normalizeImageUrl,
    setImageWithUniversalFallback,
    resolveImageUrlForBackground,
  };
})(window);
