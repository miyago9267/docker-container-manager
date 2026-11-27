const test = require('node:test');
const assert = require('node:assert');
const { createWriteGuard, parseAllowList, normalizeIp } = require('../utils/writeGuard');

function run(guard, { method = 'POST', path = '/api/services/x/power', ip, headers = {} }) {
    const res = { code: null, status(c) { this.code = c; return this; }, json() { return this; } };
    let nexted = false;
    guard({ method, path, socket: { remoteAddress: ip }, headers }, res, () => { nexted = true; });
    return { nexted, code: res.code };
}
const logs = [];
const guard = createWriteGuard(undefined, (m) => logs.push(m));

test('default allow list: npm-inner and loopback in all spellings', () => {
    for (const ip of ['172.30.0.2', '127.0.0.1', '::1', '::ffff:127.0.0.1', '::ffff:172.30.0.2', '::FFFF:127.0.0.1']) {
        assert.strictEqual(run(guard, { ip }).nexted, true, ip);
    }
});

test('other sources are rejected with 403 on every write endpoint', () => {
    for (const ip of ['172.30.0.5', '172.28.0.114', '10.0.0.1', '::ffff:172.30.0.5', '2001:db8::1', undefined, '']) {
        for (const path of ['/api/services/x/power', '/api/services/x/config/env']) {
            const r = run(guard, { ip, path });
            assert.strictEqual(r.nexted, false, `${ip} ${path}`);
            assert.strictEqual(r.code, 403);
        }
    }
});

test('X-Forwarded-For and look-alike addresses are ignored', () => {
    assert.strictEqual(run(guard, { ip: '172.30.0.9', headers: { 'x-forwarded-for': '127.0.0.1' } }).code, 403);
    assert.strictEqual(run(guard, { ip: '172.30.0.20' }).code, 403);
    assert.strictEqual(run(guard, { ip: '127.0.0.10' }).code, 403);
});

test('all non-GET methods are guarded, GET/HEAD/OPTIONS pass from anywhere', () => {
    for (const method of ['PUT', 'PATCH', 'DELETE', 'POST']) assert.strictEqual(run(guard, { method, ip: '172.30.0.9' }).code, 403, method);
    for (const method of ['GET', 'HEAD', 'OPTIONS']) assert.strictEqual(run(guard, { method, ip: '172.30.0.9' }).nexted, true, method);
});

test('read-only log search POST is not restricted', () => {
    assert.strictEqual(run(guard, { path: '/api/services/x/logs/search', ip: '172.30.0.9' }).nexted, true);
});

test('block is logged with ip and endpoint only', () => {
    logs.length = 0;
    run(guard, { ip: '172.30.0.9', path: '/api/services/x/power' });
    assert.strictEqual(logs.length, 1);
    assert.match(logs[0], /172\.30\.0\.9/);
    assert.match(logs[0], /\/api\/services\/x\/power/);
});

test('WRITE_ALLOWED_IPS overrides default; blank falls back to default', () => {
    const g = createWriteGuard(' 10.1.1.1 , ::ffff:10.1.1.2 ', () => {});
    assert.strictEqual(run(g, { ip: '10.1.1.1' }).nexted, true);
    assert.strictEqual(run(g, { ip: '10.1.1.2' }).nexted, true);
    assert.strictEqual(run(g, { ip: '127.0.0.1' }).code, 403);
    assert.strictEqual(run(createWriteGuard('  ', () => {}), { ip: '172.30.0.2' }).nexted, true);
    assert.ok(parseAllowList('').has('127.0.0.1'));
    assert.strictEqual(normalizeIp('::ffff:1.2.3.4'), '1.2.3.4');
});
