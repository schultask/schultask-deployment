// Plays cloudflared: talks to nginx-proxy:80 and sends X-Forwarded-For as the Cloudflare edge would.
const http = require('http');

const PASSWORD = 'Zq7!vLm2#pTx9wRb';
const API = 'api.ingress.test';
let failed = 0;

function call(method, path, { host = API, ip = '198.51.100.1', body, raw } = {}) {
  const data = raw ?? (body ? JSON.stringify(body) : undefined);
  return new Promise((resolve) => {
    const headers = { host, 'x-forwarded-for': ip };
    if (data) Object.assign(headers, { 'content-type': raw ? 'application/octet-stream' : 'application/json', 'content-length': Buffer.byteLength(data) });
    const req = http.request({ host: 'nginx-proxy', port: 80, method, path, headers }, (res) => {
      let text = '';
      res.on('data', (d) => (text += d));
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', (err) => resolve({ status: 0, text: err.message }));
    req.end(data);
  });
}

function check(what, got, ok) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok    ' : 'NOT OK'} ${what} -> ${got}`);
}

(async () => {
  let health;
  for (let i = 0; i < 45; i++) {
    health = await call('GET', '/health');
    if (health.status === 200) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  check('API through nginx-proxy', health.status, health.status === 200);
  if (health.status !== 200) process.exit(1);
  const front = await call('GET', '/', { host: 'app.ingress.test' });
  check('frontend through nginx-proxy', front.status, front.status === 200);

  const signup = await call('POST', '/auth/signup', { body: { orgName: 'Ingress', email: 'admin@example.test', name: 'Admin', password: PASSWORD } });
  check('sign up', signup.status, signup.status === 201);
  const login = (ip, password = PASSWORD, email = 'admin@example.test') => call('POST', '/auth/login', { ip, body: { email, password } });
  for (let i = 0; i < 5; i++) await login('203.0.113.66', `wrong-guess-${i}`);
  const real = await login('198.51.100.7');
  check('right password from another address after 5 wrong tries', real.status, real.status === 200 || real.status === 201);

  // The edge appends the real address after whatever the client sent, so a forged entry comes first.
  let last;
  for (let i = 0; i < 40; i++) last = await login(`192.0.2.${i}, 203.0.113.99`, 'wrong-password', `nobody${i}@example.test`);
  check('40 tries from one address behind forged X-Forwarded-For entries', last.status, last.status === 429);

  const two = await call('POST', '/no-such-route', { raw: Buffer.alloc(2 * 1024 * 1024) });
  check('2 MB upload reaches the backend', two.status, two.status !== 413);
  const sixty = await call('POST', '/no-such-route', { raw: Buffer.alloc(60 * 1024 * 1024) });
  check('60 MB upload is refused', sixty.status, sixty.status === 413 || sixty.status === 0);

  const list = await call('GET', '/subprocessors');
  check('subprocessor list names Cloudflare', /Cloudflare/.test(list.text), /Cloudflare/.test(list.text));
  process.exit(failed ? 1 : 0);
})();
