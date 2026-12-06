import readline from 'readline';

export interface AppConfig {
  port: number;
  upstreamUrl: string;
  musixmatchUpstreamUrl: string;
  vlessUri: string;
  userAgent: string;
}

export async function loadConfig(): Promise<AppConfig> {
  let cliVless = '';
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--vless' && args[i + 1]) {
      cliVless = args[i + 1];
      break;
    }
  }

  const port = parseInt(process.env.PORT || '3000', 10);
  const upstreamUrl = process.env.UPSTREAM_URL || 'https://lrclib.net';
  const musixmatchUpstreamUrl = process.env.MUSIXMATCH_UPSTREAM_URL || 'https://apic-desktop.musixmatch.com';
  let vlessUri = cliVless || process.env.VLESS_URI || '';
  const userAgent = process.env.USER_AGENT || 'LRCLIB-Custom-Proxy/1.0.0';

  if (!vlessUri && process.stdin.isTTY) {
    vlessUri = await promptForVless();
  }

  return {
    port,
    upstreamUrl,
    musixmatchUpstreamUrl,
    vlessUri: vlessUri.trim(),
    userAgent,
  };
}

function promptForVless(): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question('Enter VLESS VPN key (leave empty for direct connection): ', (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}
