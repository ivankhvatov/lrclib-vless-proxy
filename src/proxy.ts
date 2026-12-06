import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import http from 'http';
import https from 'https';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { URL } from 'url';
import { isXrayRunning } from './xray.js';

export function setupProxy(
  fastify: FastifyInstance,
  upstreamUrl: string,
  musixmatchUpstreamUrl: string,
  vlessUri: string,
  defaultUserAgent: string
) {
  const vlessEnabled = Boolean(vlessUri);
  let agent: SocksProxyAgent | undefined = undefined;

  if (vlessEnabled) {
    agent = new SocksProxyAgent('socks5h://127.0.0.1:10808');
  }

  const lrclibUpstream = new URL(upstreamUrl);
  const mxUpstream = new URL(musixmatchUpstreamUrl);

  // Health check endpoints
  fastify.get('/healthz', async (request, reply) => {
    return getHealthStatus(vlessEnabled, upstreamUrl, musixmatchUpstreamUrl);
  });

  fastify.get('/_proxy/health', async (request, reply) => {
    return getHealthStatus(vlessEnabled, upstreamUrl, musixmatchUpstreamUrl);
  });

  // LRCLIB routes: /lrclib or /lrclib/*
  fastify.all('/lrclib', async (request, reply) => {
    return proxyRequest(request, reply, lrclibUpstream, '', vlessEnabled, agent, defaultUserAgent);
  });

  fastify.all('/lrclib/*', async (request, reply) => {
    const prefixRemoved = request.url.replace(/^\/lrclib/, '');
    return proxyRequest(request, reply, lrclibUpstream, prefixRemoved, vlessEnabled, agent, defaultUserAgent);
  });

  // Musixmatch routes: /musixmatch or /musixmatch/*
  fastify.all('/musixmatch', async (request, reply) => {
    return proxyRequest(request, reply, mxUpstream, '', vlessEnabled, agent, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  });

  fastify.all('/musixmatch/*', async (request, reply) => {
    const prefixRemoved = request.url.replace(/^\/musixmatch/, '');
    return proxyRequest(request, reply, mxUpstream, prefixRemoved, vlessEnabled, agent, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  });

  // Fallback / legacy wildcard (maps to LRCLIB)
  fastify.all('/*', async (request, reply) => {
    if (request.url.startsWith('/healthz') || request.url.startsWith('/_proxy')) return;
    return proxyRequest(request, reply, lrclibUpstream, request.url, vlessEnabled, agent, defaultUserAgent);
  });
}

function proxyRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  upstream: URL,
  subPathAndQuery: string,
  vlessEnabled: boolean,
  agent: SocksProxyAgent | undefined,
  defaultUserAgent: string
) {
  const targetUrl = new URL(subPathAndQuery || '/', upstream.origin);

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
}

function getHealthStatus(vlessEnabled: boolean, upstreamUrl: string, musixmatchUpstreamUrl: string) {
  const vpnConnected = vlessEnabled ? isXrayRunning() : false;
  return {
    status: 'ok',
    vpn_enabled: vlessEnabled,
    vpn_connected: vlessEnabled ? vpnConnected : false,
    lrclib_upstream: upstreamUrl,
    musixmatch_upstream: musixmatchUpstreamUrl,
  };
}
