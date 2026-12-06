FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src/ ./src/

RUN npm run build

FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache curl unzip bash

# Install Xray-core
RUN bash -c "$(curl -L https://github.com/XTLS/Xray-install/raw/main/install-release.sh)" @ install

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist

EXPOSE 3000

ENV PORT=3000
ENV UPSTREAM_URL=https://lrclib.net
ENV USER_AGENT=LRCLIB-Custom-Proxy/1.0.0

CMD ["node", "dist/index.js"]
