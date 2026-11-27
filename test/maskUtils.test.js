const test = require('node:test');
const assert = require('node:assert');
const { MASK, maskEnv, maskCompose, mergeEnvForWrite } = require('../utils/maskUtils');

test('maskEnv masks sensitive keys case-insensitively and keeps others', () => {
    const out = maskEnv({ RUNNER_TOKEN: 'a', db_password: 'b', API_KEY: 'c', DISCORD_WEBHOOK_URL: 'd', SENTRY_DSN: 'e', SESSION_COOKIE: 'f', PASSWORD_SALT: 'g', PORT: '3000', NODE_ENV: 'production' });
    for (const k of ['RUNNER_TOKEN', 'db_password', 'API_KEY', 'DISCORD_WEBHOOK_URL', 'SENTRY_DSN', 'SESSION_COOKIE', 'PASSWORD_SALT']) assert.strictEqual(out[k], MASK, k);
    assert.strictEqual(out.PORT, '3000');
    assert.strictEqual(out.NODE_ENV, 'production');
});

test('maskEnv does not mutate input', () => {
    const input = { A_TOKEN: 'x' };
    maskEnv(input);
    assert.strictEqual(input.A_TOKEN, 'x');
});

test('maskCompose masks environment in map and list form, leaves rest', () => {
    const doc = { services: { a: { image: 'x:1', environment: { DB_PASS: 'p', MODE: 'm' } }, b: { environment: ['API_SECRET=s=1', 'MODE=m', 'ONLY_KEY_TOKEN'] }, c: {} } };
    const out = maskCompose(doc);
    assert.deepStrictEqual(out.services.a.environment, { DB_PASS: MASK, MODE: 'm' });
    assert.deepStrictEqual(out.services.b.environment, [`API_SECRET=${MASK}`, 'MODE=m', 'ONLY_KEY_TOKEN']);
    assert.strictEqual(out.services.a.image, 'x:1');
    assert.strictEqual(doc.services.a.environment.DB_PASS, 'p');
    assert.ok(!JSON.stringify(out).includes('s=1'));
});

test('maskCompose tolerates documents without services', () => {
    assert.strictEqual(maskCompose(null), null);
    assert.deepStrictEqual(maskCompose({}), {});
});

test('mergeEnvForWrite keeps original when incoming value is the mask', () => {
    const merged = mergeEnvForWrite({ RUNNER_TOKEN: 'real', PORT: '1' }, { RUNNER_TOKEN: MASK, PORT: '2' });
    assert.strictEqual(merged.RUNNER_TOKEN, 'real');
    assert.strictEqual(merged.PORT, '2');
});

test('mergeEnvForWrite never writes the mask for new keys', () => {
    const merged = mergeEnvForWrite({ A: '1' }, { NEW_TOKEN: MASK, NEW_OK: 'v' });
    assert.ok(!('NEW_TOKEN' in merged));
    assert.strictEqual(merged.NEW_OK, 'v');
});

test('mergeEnvForWrite lets an explicit new secret value through', () => {
    assert.strictEqual(mergeEnvForWrite({ T_TOKEN: 'old' }, { T_TOKEN: 'new' }).T_TOKEN, 'new');
});
