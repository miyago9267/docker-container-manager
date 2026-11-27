const DOCKER_PREFIX = 'docker:';
const TS_REGEX = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})(?: |$)/;

/** 'docker:rc-show-show-1' -> 'rc-show-show-1'；不是虛擬項目回傳 null。 */
function parseDockerLogName(file) {
    if (typeof file !== 'string' || !file.startsWith(DOCKER_PREFIX)) return null;
    const name = file.slice(DOCKER_PREFIX.length);
    return name || null;
}

function toDockerLogName(containerName) {
    return DOCKER_PREFIX + containerName;
}

/** 解析 `docker ps -a --format '{{.Names}}\t{{.State}}'` 的輸出。 */
function parseDockerPs(stdout) {
    return String(stdout || '')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => {
            const [name, state = ''] = line.split('\t');
            return { name, state };
        })
        .filter(c => c.name);
}

/**
 * 解析一行 `docker logs --timestamps`。
 * @returns {{ms: number, subMs: number, text: string} | null} subMs 是毫秒以下的奈秒餘數，用來穩定排序。
 */
function parseDockerLine(line) {
    const m = TS_REGEX.exec(line);
    if (!m) return null;
    const ms = Date.parse(`${m[1]}${m[3]}`) + Number((m[2] || '').slice(0, 3).padEnd(3, '0'));
    if (isNaN(ms)) return null;
    const subMs = Number((m[2] || '').slice(3, 9).padEnd(6, '0'));
    return { ms, subMs, text: line.slice(m[0].length) };
}

/** 切行並丟掉空行，沒有時間戳的續行沿用前一行的時間。 */
function splitDockerOutput(output) {
    const entries = [];
    let prev = null;
    for (const line of String(output || '').split('\n')) {
        const clean = line.endsWith('\r') ? line.slice(0, -1) : line;
        if (!clean) continue;
        const parsed = parseDockerLine(clean);
        const entry = parsed
            ? { line: clean, ms: parsed.ms, subMs: parsed.subMs }
            : { line: clean, ms: prev ? prev.ms : null, subMs: prev ? prev.subMs : 0 };
        entries.push(entry);
        prev = entry;
    }
    return entries;
}

/** 合併 stdout 與 stderr：依時間穩定排序，沒有時間的排在原位。 */
function mergeDockerOutputs(...outputs) {
    const entries = outputs.flatMap(splitDockerOutput);
    return entries
        .map((e, i) => ({ e, i }))
        .sort((a, b) => {
            if (a.e.ms == null || b.e.ms == null) return a.i - b.i;
            return (a.e.ms - b.e.ms) || (a.e.subMs - b.e.subMs) || (a.i - b.i);
        })
        .map(x => x.e);
}

/** 以毫秒時間戳過濾（含頭含尾）；沒有時間的行一律保留。 */
function filterByTimeRange(entries, fromMs, toMs) {
    return entries.filter(e => {
        if (e.ms == null) return true;
        if (fromMs != null && e.ms < fromMs) return false;
        if (toMs != null && e.ms > toMs) return false;
        return true;
    });
}

function filterBySearch(entries, search) {
    return search ? entries.filter(e => e.line.includes(search)) : entries;
}

function getTimeRangeOfEntries(entries) {
    const times = entries.filter(e => e.ms != null);
    if (times.length === 0) return { start: null, end: null };
    return { start: times[0].ms, end: times[times.length - 1].ms };
}

/** 區間邊界轉成 docker --since/--until 可用的字串（epoch 秒，含小數）。 */
function toDockerTime(ms) {
    return (ms / 1000).toFixed(3);
}

module.exports = {
    parseDockerLogName,
    toDockerLogName,
    parseDockerPs,
    parseDockerLine,
    splitDockerOutput,
    mergeDockerOutputs,
    filterByTimeRange,
    filterBySearch,
    getTimeRangeOfEntries,
    toDockerTime,
};
