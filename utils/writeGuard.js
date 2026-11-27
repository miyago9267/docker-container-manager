const DEFAULT_ALLOWED = ['172.30.0.2', '127.0.0.1', '::1', '::ffff:127.0.0.1'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const normalizeIp = (ip) => String(ip || '').trim().toLowerCase().replace(/^::ffff:/, '');

function parseAllowList(raw) {
    const list = raw && raw.trim() ? raw.split(',') : DEFAULT_ALLOWED;
    return new Set(list.map(normalizeIp).filter(Boolean));
}

// 以 POST 傳參數但不改動狀態的唯讀 endpoint
const isReadOnlyPost = (p) => /^\/api\/services\/[^/]+\/logs\/search\/?$/.test(p);

/**
 * 會改動狀態的請求（非 GET/HEAD/OPTIONS）只接受來源 IP 在允許清單內的連線。
 * 只看 socket.remoteAddress，不信任 X-Forwarded-For；放在所有路由之前，所以先於服務存在檢查。
 */
function createWriteGuard(rawAllowList = process.env.WRITE_ALLOWED_IPS, log = console.warn) {
    const allowed = parseAllowList(rawAllowList);
    return (req, res, next) => {
        if (SAFE_METHODS.has(req.method) || isReadOnlyPost(req.path)) return next();
        const ip = normalizeIp(req.socket && req.socket.remoteAddress);
        if (allowed.has(ip)) return next();
        log(`Blocked ${req.method} ${req.path} from ${ip || 'unknown'}`);
        return res.status(403).json({ success: false, message: 'Forbidden: source not allowed for write operations' });
    };
}

module.exports = { createWriteGuard, parseAllowList, normalizeIp, DEFAULT_ALLOWED };
