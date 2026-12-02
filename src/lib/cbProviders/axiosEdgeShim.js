// Lightweight fetch-based axios shim for Cloudflare Edge compatibility

async function requestUrl(method, url, body, config = {}) {
  const timeout = Number(config.timeout) || 8000;
  const headers = { ...(config.headers || {}) };
  let targetUrl = url;

  if (config.params && typeof config.params === "object") {
    const u = new URL(url);
    for (const [k, v] of Object.entries(config.params)) {
      if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
    }
    targetUrl = u.href;
  }

  const init = {
    method,
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(timeout),
  };

  if (body !== undefined && body !== null && method !== "GET" && method !== "HEAD") {
    if (typeof body === "string" || body instanceof Uint8Array) {
      init.body = body;
    } else {
      init.body = JSON.stringify(body);
      if (!headers["Content-Type"] && !headers["content-type"]) {
        headers["Content-Type"] = "application/json";
      }
    }
  }

  const res = await fetch(targetUrl, init);
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const text = await res.text();

  let data = text;
  if (config.responseType !== "text") {
    if (ct.includes("application/json") || text.trim().startsWith("{") || text.trim().startsWith("[")) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
  }

  const outHeaders = {};
  res.headers.forEach((v, k) => {
    outHeaders[k] = v;
  });

  if (!res.ok) {
    const err = new Error(`Request failed with status code ${res.status}`);
    err.response = { status: res.status, data, headers: outHeaders };
    throw err;
  }

  return { status: res.status, data, headers: outHeaders };
}

function axiosShim(configOrUrl, maybeConfig = {}) {
  if (typeof configOrUrl === "string") {
    return requestUrl(maybeConfig.method || "GET", configOrUrl, maybeConfig.data, maybeConfig);
  }
  const cfg = configOrUrl || {};
  return requestUrl(cfg.method || "GET", cfg.url, cfg.data, cfg);
}

axiosShim.get = (url, config = {}) => requestUrl("GET", url, undefined, config);
axiosShim.post = (url, data, config = {}) => requestUrl("POST", url, data, config);

module.exports = axiosShim;
module.exports.default = axiosShim;
