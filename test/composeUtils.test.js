const test = require('node:test');
const assert = require('node:assert');
const { selectComposeFile, describeCompose } = require('../utils/composeUtils');

const both = () => true;
const fakeExec = (stdout, calls = []) => async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return { stdout, stderr: '' }; };

test('uses compose.yaml when it already has containers', async () => {
    const r = await selectComposeFile('/docker/x', { exists: both, execFile: fakeExec('abc123\n') });
    assert.strictEqual(r.file, 'compose.yaml');
});

test('falls back to docker-compose.yml when compose.yaml has no containers', async () => {
    const r = await selectComposeFile('/docker/x', { exists: both, execFile: fakeExec('\n') });
    assert.strictEqual(r.file, 'docker-compose.yml');
});

test('ps is called with execFile args array incl. --orphans=false and cwd', async () => {
    const calls = [];
    await selectComposeFile('/docker/x', { exists: both, execFile: fakeExec('', calls) });
    assert.strictEqual(calls[0].cmd, 'docker');
    assert.deepStrictEqual(calls[0].args, ['compose', '-f', '/docker/x/compose.yaml', 'ps', '-a', '-q', '--orphans=false']);
    assert.strictEqual(calls[0].opts.cwd, '/docker/x');
});

test('only legacy file: no docker call', async () => {
    const calls = [];
    const r = await selectComposeFile('/d', { exists: (p) => p.endsWith('docker-compose.yml'), execFile: fakeExec('x', calls) });
    assert.strictEqual(r.file, 'docker-compose.yml');
    assert.strictEqual(calls.length, 0);
});

test('only compose.yaml: used even without containers', async () => {
    const r = await selectComposeFile('/d', { exists: (p) => p.endsWith('compose.yaml'), execFile: fakeExec('') });
    assert.strictEqual(r.file, 'compose.yaml');
});

test('no compose file: error', async () => {
    await assert.rejects(selectComposeFile('/d', { exists: () => false, execFile: fakeExec('') }), /No compose file/);
});

test('ps failure rejects instead of falling back to the legacy file', async () => {
    const failing = async () => { throw new Error('daemon down'); };
    await assert.rejects(selectComposeFile('/d', { exists: both, execFile: failing }), /Cannot determine/);
});

test('describeCompose: internal network as list, no ipv4_address', () => {
    const d = describeCompose({ services: { show: { image: 'ghcr.io/o/show:61304a8', ports: ['127.0.0.1:8080:80'], networks: ['rc-show_net'] } }, networks: { 'rc-show_net': { driver: 'bridge', ipam: { config: [{ subnet: '172.30.5.0/24' }] } } } });
    assert.strictEqual(d.image, 'ghcr.io/o/show:61304a8');
    assert.strictEqual(d.network.type, 'internal');
    assert.strictEqual(d.network.mappingDstIPv4, '127.0.0.1');
    assert.strictEqual(d.network.mappingDstPort, '8080');
    assert.strictEqual(d.network.mappingSrcPort, '80');
    assert.strictEqual(d.network.internalNetSegment, '172.30');
    assert.strictEqual(d.network.containerIPv4, undefined);
});

test('describeCompose: external ipvlan network', () => {
    const d = describeCompose({ services: { main: { image: 'i:1', networks: { ipvlan_net: { ipv4_address: '10.0.0.5' } } } }, networks: { ipvlan_net: { external: true } } });
    assert.strictEqual(d.network.type, 'external');
    assert.strictEqual(d.network.externalIPv4, '10.0.0.5');
    assert.strictEqual(d.network.externalIPv6, undefined);
});

test('describeCompose: ipvlan driver without external flag, and unknown shapes do not throw', () => {
    assert.strictEqual(describeCompose({ services: { a: { networks: { n: {} } } }, networks: { n: { driver: 'ipvlan' } } }).network.type, 'external');
    assert.strictEqual(describeCompose({ services: { a: { network_mode: 'host' } } }).network.type, 'mode');
    assert.strictEqual(describeCompose({ services: { a: {} } }).network.type, 'unknown');
    assert.strictEqual(describeCompose({}).network.type, 'unknown');
});
