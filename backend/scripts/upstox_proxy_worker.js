/**
 * Vaultra - Upstox Free Static IP Proxy Relay (Cloudflare Worker)
 * 
 * Deploy Instructions:
 * 1. Go to https://dash.cloudflare.com -> Workers & Pages -> Create Worker.
 * 2. Paste this code into the Cloudflare Worker editor and click Save & Deploy.
 * 3. Copy your Cloudflare Worker URL (e.g. https://upstox-proxy.yourname.workers.dev).
 * 4. In Vaultra UI (Accounts Modal or backend/.env), set:
 *    UPSTOX_PROXY=https://upstox-proxy.yourname.workers.dev
 */

export default {
  async fetch(request) {
    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "*",
        },
      });
    }

    const url = new URL(request.url);
    const targetUrl = "https://api.upstox.com" + url.pathname + url.search;

    const proxyHeaders = new Headers(request.headers);
    proxyHeaders.set("Host", "api.upstox.com");

    const modifiedRequest = new Request(targetUrl, {
      method: request.method,
      headers: proxyHeaders,
      body: ["GET", "HEAD"].includes(request.method) ? null : await request.blob(),
      redirect: "follow",
    });

    try {
      const response = await fetch(modifiedRequest);
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set("Access-Control-Allow-Origin", "*");
      responseHeaders.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      responseHeaders.set("Access-Control-Allow-Headers", "*");

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }
  },
};
