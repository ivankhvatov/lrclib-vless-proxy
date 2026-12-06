# Self-Hosted LRCLIB & Musixmatch Proxy with VLESS Routing

A lightweight, production-ready, self-hosted reverse proxy for **LRCLIB** (`https://lrclib.net`) and **Musixmatch API** (`https://apic-desktop.musixmatch.com`) that optionally routes all outbound upstream traffic through a user-supplied **VLESS VPN URI** (`vless://...`).

## Architecture & Tech Stack

- **Runtime:** Node.js (TypeScript) + Fastify
- **Proxy Engine:** Xray-core (handles VLESS parsing, TLS/Reality/WS/gRPC transports, and exposes a local SOCKS5 inbound).
- **Deployment:** Docker & Docker Compose ready.

---

## Getting Started

### Prerequisites

- Node.js >= 18
- `xray` binary (automatically downloaded if missing).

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
  npm run dev -- --vless "vless://..."
  ```
- **Interactive TTY Prompt:**
  If `VLESS_URI` is not set in `.env` and you run `npm run dev` in an interactive terminal, you will be prompted to enter your VLESS VPN key (or press Enter for direct connection).

---

## Docker Deployment

Build and run using Docker Compose:

```bash
docker compose up --build
```

---

## API Endpoints & Usage

The proxy exposes structured routes:

### 1. Health & VPN Status Check
```bash
curl http://localhost:3000/healthz
```

### 2. LRCLIB Requests (`/lrclib/*`)
Proxies to `https://lrclib.net/*` using the user-set VPN key.
- **Get Lyrics:**
  ```bash
  curl "http://localhost:3000/lrclib/api/get?track_name=Yellow&artist_name=Coldplay&duration=269"
  ```
- **Search Lyrics:**
  ```bash
  curl "http://localhost:3000/lrclib/api/search?track_name=Yellow&artist_name=Coldplay"
  ```

### 3. Musixmatch Requests (`/musixmatch/*`)
Proxies to `https://apic-desktop.musixmatch.com/*` using the user-set VPN key (matching `Myzel394/navidrome-musixmatch-plugin`).
- **Search Track / Get Lyrics:**
  ```bash
  curl "http://localhost:3000/musixmatch/ws/1.1/track.search?q_track=Yellow&q_artist=Coldplay&usertoken=YOUR_TOKEN&app_id=desktop-web-v1.0"
  ```
