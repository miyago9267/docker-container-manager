const test = require('node:test');
const assert = require('node:assert');
const { runPowerAction } = require('../utils/powerUtils');

const selected = { path: '/docker/s/compose.yaml', file: 'compose.yaml' };
const mk = (calls, impl) => ({
    select: async () => selected,
    execFile: async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return impl ? impl() : { stdout: '' }; },
});

test('down is rejected without running anything', async () => {
    const calls = [];
    for (const a of ['down', 'DOWN', 'Down']) {
        const r = await runPowerAction(a, 'svc-down', '/docker/s', mk(calls));
        assert.strictEqual(r.success, false);
        assert.strictEqual(r.status, 400);
        assert.match(r.message, /down/i);
    }
    assert.strictEqual(calls.length, 0);
});

test('invalid / missing / injection-like actions are rejected', async () => {
    const calls = [];
    for (const a of [undefined, null, 42, '', 'up', 'stop; rm -rf /', 'kill', '--rm']) {
        const r = await runPowerAction(a, 'svc-bad', '/docker/s', mk(calls));
        assert.strictEqual(r.success, false);
        assert.strictEqual(r.status, 400);
    }
    assert.strictEqual(calls.length, 0);
});

test('start/stop/restart run docker compose -f <selected> <action> via execFile args', async () => {
    for (const a of ['start', 'STOP', 'Restart']) {
        const calls = [];
        const r = await runPowerAction(a, 'svc-ok', '/docker/s', mk(calls));
        assert.strictEqual(r.success, true);
        assert.strictEqual(calls[0].cmd, 'docker');
        assert.deepStrictEqual(calls[0].args, ['compose', '-f', selected.path, a.toLowerCase()]);
        assert.strictEqual(calls[0].opts.cwd, '/docker/s');
    }
});

test('lock is per service: same service blocked, different service allowed, released afterwards', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const calls = [];
    const first = runPowerAction('restart', 'svc-lock-a', '/d', mk(calls, () => gate));
    await new Promise((r) => setImmediate(r));
    const blockedSame = await runPowerAction('stop', 'svc-lock-a', '/d', mk([]));
    assert.strictEqual(blockedSame.status, 409);
    const otherCalls = [];
    const other = await runPowerAction('stop', 'svc-lock-b', '/d', mk(otherCalls));
    assert.strictEqual(other.success, true);
    release();
    assert.strictEqual((await first).success, true);
    assert.strictEqual((await runPowerAction('stop', 'svc-lock-a', '/d', mk([]))).success, true);
});

test('lock is released after a failure', async () => {
    const fail = mk([], () => { throw new Error('boom'); });
    const r = await runPowerAction('stop', 'svc-fail', '/d', fail);
    assert.strictEqual(r.success, false);
    assert.strictEqual(r.status, 500);
    assert.strictEqual((await runPowerAction('stop', 'svc-fail', '/d', mk([]))).success, true);
});

test('compose file selection failure aborts the action', async () => {
    const calls = [];
    const r = await runPowerAction('start', 'svc-sel', '/d', { select: async () => { throw new Error('no compose'); }, execFile: async () => { calls.push(1); return {}; } });
    assert.strictEqual(r.success, false);
    assert.strictEqual(calls.length, 0);
});
