import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import http from 'http';
import https from 'https';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { URL } from 'url';
import { isXrayRunning } from './xray.js';

export function setupProxy(fastify: FastifyInstance, upstreamUrl: string, vlessUri: string, defaultUserAgent: string) {
  const vlessEnabled = Boolean(vlessUri);
  let agent: SocksProxyAgent | undefined = undefined;

  if (vlessEnabled) {
    agent = new SocksProxyAgent('socks5h://127.0.0.1:10808');
  }

  const upstream = new URL(upstreamUrl);

  // Health check endpoints
  fastify.get('/healthz', async (request, reply) => {
    return getHealthStatus(vlessEnabled);
  });

  fastify.get('/_proxy/health', async (request, reply) => {
    return getHealthStatus(vlessEnabled);
  });

  // Wildcard route for all proxy requests
  fastify.all('/*', async (request: FastifyRequest, reply: FastifyReply) => {
    const reqUrl = new URL(request.url, upstreamUrl);
    const targetUrl = new URL(reqUrl.pathname + reqUrl.search, upstream.origin);

    const isHttps = targetUrl.protocol === 'https:';
    const client = isHttps ? https : http;

    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(request.headers)) {
      const lowerKey = key.toLowerCase();
      if (['host', 'connection', 'keep-alive', 'transfer-encoding', 'content-length'].includes(lowerKey)) {
        continue;
      }
      if (typeof value === 'string') {
        headers[lowerKey] = value;
      } else if (Array.isArray(value)) {
        headers[lowerKey] = value.join(', ');
      }
    }

    headers['host'] = targetUrl.host;
    if (!headers['user-agent']) {
      headers['user-agent'] = defaultUserAgent;
    }

    const options = {
      hostname: targetUrl.hostname,
      port: targetUrl.port || (isHttps ? 443 : 80),
      path: targetUrl.pathname + targetUrl.search,
      method: request.method,
      headers,
      agent: vlessEnabled ? agent : undefined,
    };

    return new Promise((resolve) => {
      const proxyReq = client.request(options, (proxyRes) => {
        reply.code(proxyRes.statusCode || 500);

        for (const [key, value] of Object.entries(proxyRes.headers)) {
          if (value !== undefined) {
            reply.header(key, value);
          }
        }

        reply.send(proxyRes);
        resolve(undefined);
      });

      proxyReq.on('error', (err) => {
        console.error('[Proxy Error]', err);
        if (!reply.sent) {
          reply.code(502).send({
            error: 'Bad Gateway',
            message: 'Failed to connect to upstream or VPN proxy error',
            details: err.message,
          });
        }
        resolve(undefined);
      });

      if (request.raw) {
        request.raw.pipe(proxyReq);
      } else {
        proxyReq.end();
      }
    });
  });
}

function getHealthStatus(vlessEnabled: boolean) {
  const vpnConnected = vlessEnabled ? isXrayRunning() : false;
  return {
    status: 'ok',
    vpn_enabled: vlessEnabled,
    vpn_connected: vlessEnabled ? vpnConnected : false,
    upstream: 'https://lrclib.net',
  };
}
