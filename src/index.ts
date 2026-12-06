import Fastify from 'fastify';
import dotenv from 'dotenv';
import { loadConfig } from './config.js';
import { startXray } from './xray.js';
import { setupProxy } from './proxy.js';

dotenv.config();

async function main() {
  try {
    const config = await loadConfig();

    console.log(`[INFO] Initializing LRCLIB & Musixmatch Proxy...`);
    console.log(`[INFO] LRCLIB Upstream: ${config.upstreamUrl}`);
    console.log(`[INFO] Musixmatch Upstream: ${config.musixmatchUpstreamUrl}`);
    console.log(`[INFO] User-Agent: ${config.userAgent}`);

    // Start Xray if VLESS URI is provided
    await startXray(config.vlessUri);

    const fastify = Fastify({
      logger: true,
    });

    setupProxy(fastify, config.upstreamUrl, config.musixmatchUpstreamUrl, config.vlessUri, config.userAgent);

    await fastify.listen({ port: config.port, host: '0.0.0.0' });
    console.log(`[INFO] Proxy running at http://0.0.0.0:${config.port}`);
  } catch (err) {
    console.error('[FATAL] Failed to start proxy:', err);
    process.exit(1);
  }
}

main();
