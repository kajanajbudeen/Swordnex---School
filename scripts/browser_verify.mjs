import fs from 'fs';
import path from 'path';
import net from 'net';
import crypto from 'crypto';
import { spawn } from 'child_process';

const ARTIFACT_DIR = 'C:/Users/NAJBUDEEN/.gemini/antigravity/brain/595b157a-2eaf-48d2-84bf-5bc086327348';
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TMP_PROFILE = 'E:/school/.chrome-verify-tmp';

function loadEnv() {
  const raw = fs.readFileSync('E:/school/.env', 'utf8');
  const map = {};
  for (const l of raw.split(/\r?\n/)) {
    const i = l.indexOf('=');
    if (i === -1) continue;
    let v = l.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    map[l.slice(0, i).trim()] = v;
  }
  return map;
}

class SimpleCdpClient {
  constructor(wsUrl) {
    this.wsUrl = new URL(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.buffer = Buffer.alloc(0);
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = net.createConnection(Number(this.wsUrl.port), this.wsUrl.hostname, () => {
        const key = crypto.randomBytes(16).toString('base64');
        const req = [
          `GET ${this.wsUrl.pathname} HTTP/1.1`,
          `Host: ${this.wsUrl.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n',
        ].join('\r\n');
        this.socket.write(req);
      });

      let upgraded = false;
      this.socket.on('data', (chunk) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (!upgraded) {
          const idx = this.buffer.indexOf('\r\n\r\n');
          if (idx === -1) return;
          upgraded = true;
          this.buffer = this.buffer.slice(idx + 4);
          resolve();
        }
        this._parseFrames();
      });
      this.socket.on('error', reject);
    });
  }

  _parseFrames() {
    while (this.buffer.length >= 2) {
      const b1 = this.buffer[0];
      const b2 = this.buffer[1];
      let len = b2 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      if (this.buffer.length < offset + len) return;
      const payload = this.buffer.slice(offset, offset + len).toString('utf8');
      this.buffer = this.buffer.slice(offset + len);
      if ((b1 & 0x0f) === 0x01) {
        const msg = JSON.parse(payload);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        } else if (msg.method) {
          this.events.push(msg);
        }
      }
    }
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const json = JSON.stringify({ id, method, params });
    const payload = Buffer.from(json, 'utf8');
    const mask = crypto.randomBytes(4);
    let header;
    if (payload.length < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x81;
      header[1] = 0x80 | payload.length;
      mask.copy(header, 2);
    } else {
      header = Buffer.alloc(8);
      header[0] = 0x81;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(payload.length, 2);
      mask.copy(header, 4);
    }
    const masked = Buffer.alloc(payload.length);
    for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
    this.socket.write(Buffer.concat([header, masked]));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  close() {
    this.socket?.destroy();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  fs.mkdirSync(TMP_PROFILE, { recursive: true });
  const env = loadEnv();

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=9229',
    `--user-data-dir=${TMP_PROFILE}`,
    '--window-size=1440,900',
    'about:blank',
  ], { stdio: 'ignore' });

  let targets = [];
  for (let i = 0; i < 20; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9229/json/list');
      targets = await r.json();
      if (targets.length > 0 && targets[0].webSocketDebuggerUrl) break;
    } catch {}
    await sleep(400);
  }
  if (!targets.length) throw new Error('Chrome CDP failed to start');

  const cdp = new SimpleCdpClient(targets[0].webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');

  const consoleErrors = [];
  const failedRequests = [];

  const capture = async (fileName) => {
    const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const out = path.join(ARTIFACT_DIR, fileName);
    fs.writeFileSync(out, Buffer.from(res.data, 'base64'));
    console.log(`[SCREENSHOT] Saved ${out}`);
  };

  const navigateAndWait = async (url, waitMs = 1500) => {
    await cdp.send('Page.navigate', { url });
    await sleep(waitMs);
  };

  // 1. Landing Page
  await navigateAndWait('http://localhost:5173', 2000);
  const landingCheck = await cdp.send('Runtime.evaluate', { expression: 'document.body.innerText.includes("SwordNex EduOS")', returnByValue: true });
  console.log('[CHECK] Landing page rendered SwordNex EduOS:', landingCheck.result.value);
  await capture('verify_landing.png');

  // 2. Login Page (verify NO prefilled password!)
  await navigateAndWait('http://localhost:5173/login', 1500);
  const prefillCheck = await cdp.send('Runtime.evaluate', {
    expression: '(() => { const p = document.querySelector("input[type=password]"); return p ? p.value : "none"; })()',
    returnByValue: true,
  });
  console.log('[CHECK] Login password field prefilled length (must be 0):', prefillCheck.result.value.length);

  // Fill and submit real Super Admin credentials via React-compatible native setter
  await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const setVal = (el, val) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setVal(document.querySelector('input[type=email]'), ${JSON.stringify(env.SUPER_ADMIN_EMAIL)});
      setVal(document.querySelector('input[type=password]'), ${JSON.stringify(env.SUPER_ADMIN_PASSWORD)});
      document.querySelector('button[type=submit]').click();
    })()`,
  });
  await sleep(2500);
  const postLoginUrl = await cdp.send('Runtime.evaluate', { expression: 'window.location.href', returnByValue: true });
  console.log('[CHECK] Post-login URL:', postLoginUrl.result.value);
  await capture('verify_super_admin_hq.png');

  // 3. Dashboard Overview
  await navigateAndWait('http://localhost:5173/dashboard', 2000);
  await capture('verify_dashboard_dark.png');

  // 4. Test Tamil Localization + Light Mode Toggle
  await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const langBtn = btns.find(b => b.innerText.includes('EN'));
      if (langBtn) langBtn.click();
      const themeBtn = document.querySelector('button[aria-label="Toggle Theme"]');
      if (themeBtn) themeBtn.click();
    })()`,
  });
  await sleep(1000);
  await capture('verify_dashboard_tamil_light.png');

  // 5. Public Institution Portal
  await navigateAndWait('http://localhost:5173/portal', 1500);
  await capture('verify_public_portal.png');

  // 6. Mobile Responsive Viewport (390x844)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await navigateAndWait('http://localhost:5173/', 2500);
  await capture('verify_mobile_responsive.png');

  // Reset desktop & inspect Swagger Docs
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await navigateAndWait('http://localhost:4000/api/docs', 2000);
  await capture('verify_swagger_docs.png');

  for (const ev of cdp.events) {
    if (ev.method === 'Runtime.consoleAPICalled' && ev.params.type === 'error') {
      consoleErrors.push(ev.params.args?.map((a) => a.value || a.description).join(' '));
    }
    if (ev.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(ev.params.exceptionDetails?.text || 'Uncaught JS exception');
    }
    if (ev.method === 'Network.responseReceived' && ev.params.response?.status >= 400) {
      failedRequests.push(`${ev.params.response.status} ${ev.params.response.url}`);
    }
  }

  console.log('[SUMMARY] Browser Console Errors:', consoleErrors.length, consoleErrors);
  console.log('[SUMMARY] HTTP >=400 Network Responses:', failedRequests.length, failedRequests);

  cdp.close();
  chrome.kill();
  try { fs.rmSync(TMP_PROFILE, { recursive: true, force: true }); } catch {}
}

main().catch((e) => {
  console.error('[BROWSER VERIFY ERROR]', e);
  process.exit(1);
});
