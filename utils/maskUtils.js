const MASK = '********';
const SENSITIVE_KEY = /(PASS|SECRET|TOKEN|KEY|PRIVATE|CREDENTIAL|WEBHOOK|DSN|AUTH|COOKIE|SALT)/i;

const isSensitiveKey = (key) => SENSITIVE_KEY.test(String(key));

/** 回傳新的物件；key 符合規則的值一律換成 MASK。 */
function maskEnv(env) {
    const out = {};
    for (const [k, v] of Object.entries(env || {})) out[k] = isSensitiveKey(k) ? MASK : v;
    return out;
}

/** 遮罩 compose 內每個 service 的 environment（map 與 "KEY=value" 清單兩種寫法）；不修改輸入。 */
function maskCompose(doc) {
    if (!doc || typeof doc !== 'object' || !doc.services || typeof doc.services !== 'object') return doc;
    const services = {};
    for (const [name, svc] of Object.entries(doc.services)) {
        const env = svc && svc.environment;
        if (Array.isArray(env)) {
            services[name] = {
                ...svc,
                environment: env.map((item) => {
                    if (typeof item !== 'string') return item;
                    const i = item.indexOf('=');
                    return i > 0 && isSensitiveKey(item.slice(0, i)) ? `${item.slice(0, i)}=${MASK}` : item;
                }),
            };
        } else if (env && typeof env === 'object') {
            services[name] = { ...svc, environment: maskEnv(env) };
        } else {
            services[name] = svc;
        }
    }
    return { ...doc, services };
}

/**
 * 合併要寫回 .env 的資料：值等於 MASK 的項目一律略過（原值保留，原本不存在的 key 也不新增），
 * 避免遮罩字串被寫進檔案。
 */
function mergeEnvForWrite(existing, incoming) {
    const merged = { ...(existing || {}) };
    for (const [k, v] of Object.entries(incoming || {})) {
        if (v === MASK) continue;
        merged[k] = v;
    }
    return merged;
}

module.exports = { MASK, SENSITIVE_KEY, isSensitiveKey, maskEnv, maskCompose, mergeEnvForWrite };
