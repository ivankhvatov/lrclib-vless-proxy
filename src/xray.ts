import { spawn, ChildProcess, execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as net from 'net';
import { parseVlessUri, generateXrayConfig } from './vless.js';

let xrayProcess: ChildProcess | null = null;
let tempConfigPath: string | null = null;

function getXrayExecutablePath(): string {
  // Check if xray is in PATH
  try {
    const isWindows = process.platform === 'win32';
    const checkCmd = isWindows ? 'where xray' : 'which xray';
    execSync(checkCmd, { stdio: 'ignore' });
    return 'xray';
  } catch (e) {
    // Not in PATH
  }

  // Check local bin/xray
  const localBin = path.join(process.cwd(), 'bin', process.platform === 'win32' ? 'xray.exe' : 'xray');
  if (fs.existsSync(localBin)) {
    return localBin;
  }

  // Download Xray binary automatically
  console.log('[INFO] Xray binary not found in PATH or ./bin. Downloading Xray-core automatically...');
  downloadXrayBinary(localBin);
  return localBin;
}

function downloadXrayBinary(destPath: string) {
  const platform = process.platform;
  const arch = process.arch;

  let zipName = '';
  if (platform === 'darwin') {
    if (arch === 'arm64') zipName = 'Xray-macos-arm64.zip';
    else zipName = 'Xray-macos-64.zip';
  } else if (platform === 'linux') {
    if (arch === 'x64') zipName = 'Xray-linux-64.zip';
    else if (arch === 'arm64') zipName = 'Xray-linux-arm64-v8a.zip';
    else zipName = 'Xray-linux-64.zip';
  } else {
    throw new Error(`Unsupported platform/architecture for automatic Xray download: ${platform}/${arch}`);
  }

  const downloadUrl = `https://github.com/XTLS/Xray-core/releases/latest/download/${zipName}`;
  const binDir = path.dirname(destPath);
  if (!fs.existsSync(binDir)) {
    fs.mkdirSync(binDir, { recursive: true });
  }

  const tempZip = path.join(binDir, 'xray-temp.zip');
  console.log(`[INFO] Downloading from ${downloadUrl}...`);

  try {
    execSync(`curl -L -o "${tempZip}" "${downloadUrl}"`, { stdio: 'inherit' });
    console.log('[INFO] Extracting Xray binary...');
    
    if (platform === ('win32' as any)) {
      execSync(`powershell -Command "Expand-Archive -Path '${tempZip}' -DestinationPath '${binDir}' -Force"`, { stdio: 'inherit' });
    } else {
      execSync(`unzip -o "${tempZip}" xray -d "${binDir}"`, { stdio: 'inherit' });
      execSync(`chmod +x "${destPath}"`, { stdio: 'inherit' });
    }

    if (fs.existsSync(tempZip)) {
      fs.unlinkSync(tempZip);
    }
    console.log('[INFO] Xray binary downloaded and set up successfully.');
  } catch (err) {
    console.error('[ERROR] Failed to download/extract Xray binary:', err);
    throw new Error('Xray-core binary is required for VLESS routing but could not be downloaded automatically.');
  }
}

export async function startXray(vlessUri: string, socksPort: number = 10808): Promise<boolean> {
  if (!vlessUri) {
    console.log('[INFO] Starting in DIRECT mode (no VPN).');
    return false;
  }

  console.log('[INFO] Parsing VLESS URI and setting up Xray-core...');
  const vlessConfig = parseVlessUri(vlessUri);
  const xrayConfigObj = generateXrayConfig(vlessConfig, socksPort);

  tempConfigPath = path.join(process.cwd(), `xray-config-${Date.now()}.json`);
  fs.writeFileSync(tempConfigPath, JSON.stringify(xrayConfigObj, null, 2), 'utf-8');

  const xrayPath = getXrayExecutablePath();
  console.log(`[INFO] Spawning Xray process from "${xrayPath}" with SOCKS5 inbound on 127.0.0.1:${socksPort}...`);
  
  xrayProcess = spawn(xrayPath, ['run', '-c', tempConfigPath], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  xrayProcess.stdout?.on('data', (data) => {
    process.stdout.write(`[Xray] ${data}`);
  });

  xrayProcess.stderr?.on('data', (data) => {
    process.stderr.write(`[Xray Error] ${data}`);
  });

  xrayProcess.on('error', (err) => {
    console.error('[ERROR] Failed to start Xray process:', err);
  });

  xrayProcess.on('exit', (code, signal) => {
    console.log(`[INFO] Xray process exited with code ${code} and signal ${signal}`);
    cleanupTempConfig();
  });

  await waitForPort('127.0.0.1', socksPort, 15000);
  console.log(`[INFO] Xray SOCKS5 proxy is ready and listening on 127.0.0.1:${socksPort}`);

  setupShutdownHandlers();

  return true;
}

function waitForPort(host: string, port: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();

    const check = () => {
      const socket = new net.Socket();
      socket.setTimeout(1000);

      socket.on('connect', () => {
        socket.destroy();
        resolve();
      });

      socket.on('timeout', () => {
        socket.destroy();
        retry();
      });

      socket.on('error', () => {
        socket.destroy();
        retry();
      });

      socket.connect(port, host);
    };

    const retry = () => {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(`Timeout waiting for Xray SOCKS5 port ${host}:${port} to open`));
      } else {
        setTimeout(check, 500);
      }
    };

    check();
  });
}

function cleanupTempConfig() {
  if (tempConfigPath && fs.existsSync(tempConfigPath)) {
    try {
      fs.unlinkSync(tempConfigPath);
    } catch (e) {
      // ignore
    }
    tempConfigPath = null;
  }
}

function setupShutdownHandlers() {
  const shutdown = () => {
    if (xrayProcess) {
      console.log('[INFO] Stopping Xray process...');
      xrayProcess.kill('SIGTERM');
      xrayProcess = null;
    }
    cleanupTempConfig();
    process.exit(0);
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  process.once('exit', () => {
    if (xrayProcess) {
      xrayProcess.kill('SIGKILL');
    }
    cleanupTempConfig();
  });
}

export function isXrayRunning(): boolean {
  return xrayProcess !== null && xrayProcess.exitCode === null;
}
