# Self-Hosted LRCLIB Proxy with VLESS Routing

A lightweight, production-ready, self-hosted reverse proxy for **LRCLIB** (`https://lrclib.net`) that optionally routes all outbound upstream traffic through a user-supplied **VLESS VPN URI** (`vless://...`).

## Architecture & Tech Stack

- **Runtime:** Node.js (TypeScript) + Fastify
- **Proxy Engine:** Xray-core (handles VLESS parsing, TLS/Reality/WS/gRPC transports, and exposes a local SOCKS5 inbound).
- **Deployment:** Docker & Docker Compose ready.

---

## Getting Started

### Prerequisites

- Node.js >= 18
- `xray` binary installed locally (if running in VPN mode outside Docker; optional for direct mode).

### Installation

1. Clone or download the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy environment configuration:
   ```bash
   cp .env.example .env
   ```

### Running Locally

- **Direct Mode (No VPN):**
  ```bash
  npm run dev
  ```
- **VPN Mode via CLI Flag:**
  ```bash
  npm run dev -- --vless "vless://uuid@host:port?encryption=none&security=reality&type=tcp&sni=...&pbk=...&sid=..."
  ```
- **Interactive TTY Prompt:**
  If `VLESS_URI` is not set in `.env` and you run `npm run dev` in an interactive terminal, you will be prompted:
  ```
  Enter VLESS VPN key (leave empty for direct connection):
  ```
  Press `Enter` to skip and run in direct mode, or paste your VLESS URI.

---

## Docker Deployment

Build and run using Docker Compose:

```bash
docker compose up --build
```

For interactive TTY prompt inside Docker:
```bash
docker compose run --rm lrclib-proxy
```

---

## API Endpoints & Usage

Once running, the proxy mirrors `https://lrclib.net` at `http://localhost:3000`.

### 1. Health & VPN Status Check
```bash
curl http://localhost:3000/healthz
```
Response:
```json
{
  "status": "ok",
  "vpn_enabled": true,
  "vpn_connected": true,
  "upstream": "https://lrclib.net"
}
```

### 2. Search Lyrics (`/api/search`)
```bash
curl "http://localhost:3000/api/search?track_name=Yellow&artist_name=Coldplay"
```

### 3. Get Lyrics (`/api/get`)
```bash
curl "http://localhost:3000/api/get?track_name=Yellow&artist_name=Coldplay&album_name=Parachutes&duration=269"
```
