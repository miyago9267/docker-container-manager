const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../utils/dockerLogUtils');

test('parseDockerLogName 只接受 docker: 前綴', () => {
    assert.equal(U.parseDockerLogName('docker:rc-show-show-1'), 'rc-show-show-1');
    assert.equal(U.parseDockerLogName('app.log'), null);
    assert.equal(U.parseDockerLogName('docker:'), null);
    assert.equal(U.parseDockerLogName(undefined), null);
    assert.equal(U.toDockerLogName('x-1'), 'docker:x-1');
});

test('parseDockerPs 解析名稱與狀態', () => {
    const out = 'rc-show-show-1\trunning\nrc-old-1\texited\n\n';
    assert.deepEqual(U.parseDockerPs(out), [
        { name: 'rc-show-show-1', state: 'running' },
        { name: 'rc-old-1', state: 'exited' },
    ]);
    assert.deepEqual(U.parseDockerPs(''), []);
});

test('parseDockerLine 解析奈秒時間戳與訊息', () => {
    const p = U.parseDockerLine('2026-11-27T01:02:03.123456789Z hello world');
    assert.equal(p.ms, Date.UTC(2026, 10, 27, 1, 2, 3, 123));
    assert.equal(p.subMs, 456789);
    assert.equal(p.text, 'hello world');
    const q = U.parseDockerLine('2026-11-27T01:02:03Z x');
    assert.equal(q.ms, Date.UTC(2026, 10, 27, 1, 2, 3));
    const r = U.parseDockerLine('2026-11-27T09:02:03.5+08:00 x');
    assert.equal(r.ms, Date.UTC(2026, 10, 27, 1, 2, 3, 500));
    assert.equal(U.parseDockerLine('no timestamp'), null);
});

test('splitDockerOutput 丟空行、續行沿用前一行時間', () => {
    const e = U.splitDockerOutput('2026-11-27T01:00:00Z a\r\n\n  at stack\n2026-11-27T01:00:01Z b\n');
    assert.equal(e.length, 3);
    assert.equal(e[1].ms, e[0].ms);
    assert.equal(e[2].ms, e[0].ms + 1000);
});

test('mergeDockerOutputs 依時間合併 stdout 與 stderr', () => {
    const out = '2026-11-27T01:00:00Z o1\n2026-11-27T01:00:02Z o2\n';
    const err = '2026-11-27T01:00:01Z e1\n';
    assert.deepEqual(U.mergeDockerOutputs(out, err).map(e => e.line.slice(-2)), ['o1', 'e1', 'o2']);
});

test('filterByTimeRange 含頭含尾，無時間的行保留', () => {
    const e = U.splitDockerOutput('2026-11-27T01:00:00Z a\n2026-11-27T01:00:01Z b\n2026-11-27T01:00:02Z c\n');
    const base = e[0].ms;
    assert.equal(U.filterByTimeRange(e, base + 1000, base + 2000).length, 2);
    assert.equal(U.filterByTimeRange(e, null, base + 999).length, 1);
    assert.equal(U.filterByTimeRange(e, base + 3000, null).length, 0);
    assert.equal(U.filterByTimeRange(e, null, null).length, 3);
    assert.equal(U.filterByTimeRange([{ line: 'x', ms: null, subMs: 0 }], base, base).length, 1);
});

test('filterBySearch 與 getTimeRangeOfEntries', () => {
    const e = U.splitDockerOutput('2026-11-27T01:00:00Z foo\n2026-11-27T01:00:05Z bar\n');
    assert.equal(U.filterBySearch(e, 'bar').length, 1);
    assert.equal(U.filterBySearch(e, '').length, 2);
    assert.deepEqual(U.getTimeRangeOfEntries(e), { start: e[0].ms, end: e[1].ms });
    assert.deepEqual(U.getTimeRangeOfEntries([]), { start: null, end: null });
});

test('toDockerTime 輸出 epoch 秒', () => {
    assert.equal(U.toDockerTime(1700000000123), '1700000000.123');
});
