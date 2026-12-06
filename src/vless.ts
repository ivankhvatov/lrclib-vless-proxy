export interface VlessConfig {
  uuid: string;
  address: string;
  port: number;
  encryption: string;
  security: 'none' | 'tls' | 'reality';
  network: 'tcp' | 'ws' | 'grpc' | 'httpupgrade';
  sni?: string;
  fp?: string;
  pbk?: string;
  sid?: string;
  spx?: string;
  path?: string;
  host?: string;
  serviceName?: string;
  flow?: string;
  remarks?: string;
}

export function parseVlessUri(uri: string): VlessConfig {
  if (!uri.startsWith('vless://')) {
    throw new Error('Invalid VLESS URI: must start with vless://');
  }

  const withoutProtocol = uri.slice(8);
  const [authAndAddress, rest] = withoutProtocol.split('?');
  const [uuid, addressAndPort] = authAndAddress.split('@');

  if (!uuid || !addressAndPort) {
    throw new Error('Invalid VLESS URI format: missing UUID or address');
  }

  let address = '';
  let port = 443;
  if (addressAndPort.startsWith('[')) {
    const closingBracket = addressAndPort.indexOf(']');
    address = addressAndPort.slice(1, closingBracket);
    const portStr = addressAndPort.slice(closingBracket + 2);
    if (portStr) port = parseInt(portStr, 10);
  } else {
    const lastColon = addressAndPort.lastIndexOf(':');
    if (lastColon === -1) {
      address = addressAndPort;
    } else {
      address = addressAndPort.slice(0, lastColon);
      port = parseInt(addressAndPort.slice(lastColon + 1), 10);
    }
  }

  const queryAndRemarks = rest || '';
  const [queryString, remarksEncoded] = queryAndRemarks.split('#');
  const remarks = remarksEncoded ? decodeURIComponent(remarksEncoded) : '';

  const params = new URLSearchParams(queryString);

  const encryption = params.get('encryption') || 'none';
  const security = (params.get('security') as 'none' | 'tls' | 'reality') || 'none';
  const network = (params.get('type') || params.get('network') || 'tcp') as 'none' | 'tcp' | 'ws' | 'grpc' | 'httpupgrade';
  const sni = params.get('sni') || params.get('host') || undefined;
  const fp = params.get('fp') || undefined;
  const pbk = params.get('pbk') || undefined;
  const sid = params.get('sid') || undefined;
  const spx = params.get('spx') || undefined;
  const path = params.get('path') || undefined;
  const host = params.get('host') || undefined;
  const serviceName = params.get('serviceName') || params.get('servicename') || undefined;
  const flow = params.get('flow') || undefined;

  return {
    uuid,
    address,
    port,
    encryption,
    security,
    network: network === 'none' ? 'tcp' : network,
    sni,
    fp,
    pbk,
    sid,
    spx,
    path,
    host,
    serviceName,
    flow,
    remarks,
  };
}

export function generateXrayConfig(vless: VlessConfig, localSocksPort: number) {
  const streamSettings: any = {
    network: vless.network,
    security: vless.security,
  };

  if (vless.security === 'tls') {
    streamSettings.tlsSettings = {
      allowInsecure: false,
      serverName: vless.sni || vless.address,
      ...(vless.fp ? { fingerprint: vless.fp } : {}),
    };
  } else if (vless.security === 'reality') {
    streamSettings.realitySettings = {
      show: false,
      fingerprint: vless.fp || 'chrome',
      serverName: vless.sni || vless.address,
      publicKey: vless.pbk || '',
      shortId: vless.sid || '',
      ...(vless.spx ? { spx: vless.spx } : {}),
    };
  }

  if (vless.network === 'ws') {
    streamSettings.wsSettings = {
      path: vless.path || '/',
      ...(vless.host ? { headers: { Host: vless.host } } : {}),
    };
  } else if (vless.network === 'grpc') {
    streamSettings.grpcSettings = {
      serviceName: vless.serviceName || '',
    };
  } else if (vless.network === 'httpupgrade') {
    streamSettings.httpupgradeSettings = {
      path: vless.path || '/',
      ...(vless.host ? { host: vless.host } : {}),
    };
  }

  const userObj: any = {
    id: vless.uuid,
    encryption: vless.encryption,
  };
  if (vless.flow) {
    userObj.flow = vless.flow;
  }

  return {
    log: {
      loglevel: 'warning',
    },
    inbounds: [
      {
        tag: 'socks-in',
        port: localSocksPort,
        listen: '127.0.0.1',
        protocol: 'socks',
        settings: {
          auth: 'noauth',
          udp: true,
        },
      },
    ],
    outbounds: [
      {
        tag: 'proxy',
        protocol: 'vless',
        settings: {
          vnext: [
            {
              address: vless.address,
              port: vless.port,
              users: [userObj],
            },
          ],
        },
        streamSettings,
      },
      {
        tag: 'direct',
        protocol: 'freedom',
      },
    ],
  };
}
