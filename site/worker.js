const RELEASE = Object.freeze({
  ok: true,
  repository: 'nekobyran/easy-dream-skin',
  tag: 'v1.5.5',
  releaseUrl: 'https://github.com/nekobyran/easy-dream-skin/releases/tag/v1.5.5',
  license: {
    spdx: 'MIT',
    url: 'https://github.com/nekobyran/easy-dream-skin/blob/main/LICENSE',
  },
  asset: {
    name: 'NahidaCodexDreamSkin-Setup-v1.5.5.exe',
    size: 25160746,
    sha256: '7d2a2050cfcc8f97658c040277530873ab651a9f5f9c352c13afe4b787e429fb',
    downloadUrl: 'https://github.com/nekobyran/easy-dream-skin/releases/download/v1.5.5/NahidaCodexDreamSkin-Setup-v1.5.5.exe',
  },
});

const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests",
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
});

function json(value, status = 200) {
  const headers = new Headers({
    ...SECURITY_HEADERS,
    'Cache-Control': 'public, max-age=300, no-transform',
    'Content-Type': 'application/json; charset=utf-8',
  });
  return new Response(JSON.stringify(value), { status, headers });
}

function withSecurityHeaders(response) {
  const secured = new Response(response.body, response);
  Object.entries(SECURITY_HEADERS).forEach(([key, value]) => secured.headers.set(key, value));
  if ((secured.headers.get('Content-Type') || '').includes('text/html')) {
    secured.headers.set('Cache-Control', 'public, max-age=0, must-revalidate, no-transform');
  }
  return secured;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json({ ok: false, error: 'method_not_allowed' }, 405);
    }
    if (url.pathname === '/health') {
      return json({ ok: true, service: 'easy-dream-skin-release', version: RELEASE.tag });
    }
    if (url.pathname === '/api/release') {
      return json(RELEASE);
    }
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },
};
