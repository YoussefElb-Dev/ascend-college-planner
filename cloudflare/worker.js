import { createAccountHandler } from '../server/account-service.js';

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const STATIC_ASSET_RE = /\.(?:css|svg|png|jpg|jpeg|webp|ico|woff2)$/i;

async function runAccountHandler(request, env) {
  const mergedEnv = {
    ...(typeof process !== 'undefined' && process.env ? process.env : {}),
    ...env,
  };
  const handle = createAccountHandler({ env: mergedEnv });

  const headersObj = {};
  for (const [k, v] of request.headers.entries()) {
    headersObj[k.toLowerCase()] = v;
  }
  if (!headersObj['x-real-ip'] && headersObj['cf-connecting-ip']) {
    headersObj['x-real-ip'] = headersObj['cf-connecting-ip'];
  }

  let bodyText = '';
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    bodyText = await request.text();
  }

  const url = new URL(request.url);
  const reqAdapter = {
    method: request.method,
    url: url.pathname + url.search,
    headers: headersObj,
    body: bodyText || undefined,
    async *[Symbol.asyncIterator]() {
      if (bodyText) yield bodyText;
    },
  };

  const responseHeaders = new Headers(BASE_HEADERS);
  let statusCode = 200;
  let responseBody = null;

  const resAdapter = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code) {
      statusCode = code;
    },
    setHeader(name, value) {
      if (Array.isArray(value)) {
        responseHeaders.delete(name);
        for (const item of value) {
          responseHeaders.append(name, String(item));
        }
      } else {
        responseHeaders.set(name, String(value));
      }
    },
    end(chunk) {
      if (chunk !== undefined) {
        responseBody = chunk;
      }
    },
  };

  await handle(reqAdapter, resAdapter);

  return new Response(responseBody, {
    status: statusCode,
    headers: responseHeaders,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/account') {
      return runAccountHandler(request, env);
    }

    if (!env.ASSETS) {
      return new Response('Static assets binding unavailable', { status: 503, headers: BASE_HEADERS });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    for (const [k, v] of Object.entries(BASE_HEADERS)) {
      headers.set(k, v);
    }
    if (url.pathname === '/sw.js') {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    } else if (STATIC_ASSET_RE.test(url.pathname)) {
      headers.set('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800');
    }
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
