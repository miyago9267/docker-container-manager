const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dcm-test-'));
process.env.CONTAINER_DIR = root;
process.env.HOST_IP = '127.0.0.1';
const DockerModule = require('../dockerModule');
const { MASK } = require('../utils/maskUtils');

const dir = path.join(root, 'svc');
fs.mkdirSync(dir);
fs.writeFileSync(path.join(dir, '.env'), 'RUNNER_TOKEN=real-token-value\nPORT=3000\n');
fs.writeFileSync(path.join(dir, 'docker-compose.yml'), 'services:\n  svc:\n    image: a/b:1\n    environment:\n      DB_PASS: hunter2\n      MODE: x\n');

test.after(() => fs.rmSync(root, { recursive: true, force: true }));

test('getServiceConfig masks .env and compose environment values', async () => {
    const cfg = await DockerModule.getServiceConfig('svc');
    assert.strictEqual(cfg.RUNNER_TOKEN, MASK);
    assert.strictEqual(cfg.PORT, '3000');
    assert.strictEqual(cfg.dockerCompose.services.svc.environment.DB_PASS, MASK);
    assert.strictEqual(cfg.dockerCompose.services.svc.environment.MODE, 'x');
    assert.ok(!JSON.stringify(cfg).includes('real-token-value'));
    assert.ok(!JSON.stringify(cfg).includes('hunter2'));
});

test('saving the masked value back keeps the original in the file', async () => {
    const r = await DockerModule.writeServiceEnvConfig('svc', { RUNNER_TOKEN: MASK, PORT: '4000', NEW_SECRET: MASK });
    assert.strictEqual(r.success, true);
    const content = fs.readFileSync(path.join(dir, '.env'), 'utf-8');
    assert.ok(content.includes('real-token-value'));
    assert.ok(!content.includes(MASK));
    assert.ok(content.includes('4000'));
    assert.ok(!content.includes('NEW_SECRET'));
});

test('writeServiceEnvConfig rejects non-object payloads and unknown services', async () => {
    assert.strictEqual((await DockerModule.writeServiceEnvConfig('svc', 'x')).success, false);
    assert.strictEqual((await DockerModule.writeServiceEnvConfig('../etc', { A: '1' })).success, false);
});

test('powerAction rejects down and unknown services', async () => {
    const down = await DockerModule.powerAction('down', 'svc');
    assert.strictEqual(down.success, false);
    assert.strictEqual(down.status, 400);
    assert.strictEqual((await DockerModule.powerAction('stop', '../etc')).status, 404);
});

test('getServiceConfigData reads the selected compose file (legacy only)', async () => {
    const d = await DockerModule.getServiceConfigData('svc');
    assert.strictEqual(d.image, 'a/b:1');
    assert.strictEqual(d.composeFile, 'docker-compose.yml');
});
