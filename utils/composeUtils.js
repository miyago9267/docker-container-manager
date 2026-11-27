const fs = require('fs');
const path = require('path');

const NEW_FILE = 'compose.yaml';
const LEGACY_FILE = 'docker-compose.yml';

/**
 * 決定服務目錄要用哪一份 compose 檔。
 * - compose.yaml 的服務已有容器（含停止的）-> compose.yaml
 * - 否則 docker-compose.yml；只有 compose.yaml 存在時（尚未建立過容器）用 compose.yaml
 * - 兩份都沒有 -> 丟錯
 * 用 --orphans=false：同一個 project 下舊檔的容器會被當成 orphan 列出，造成誤判。
 * ps 執行失敗時丟錯，不退回舊檔，避免電源操作落到錯的那一份。
 *
 * @param {string} serviceDir
 * @param {{execFile?: Function, exists?: (p: string) => boolean}} [deps] 測試可注入
 * @returns {Promise<{file: string, path: string}>}
 */
async function selectComposeFile(serviceDir, deps = {}) {
    const exists = deps.exists || fs.existsSync;
    let run = deps.execFile;
    if (!run) {
        const { promisify } = require('util');
        run = promisify(require('child_process').execFile);
    }
    const newPath = path.join(serviceDir, NEW_FILE);
    const legacyPath = path.join(serviceDir, LEGACY_FILE);
    const hasNew = exists(newPath);
    const hasLegacy = exists(legacyPath);

    if (!hasNew && !hasLegacy) {
        throw new Error(`No compose file (${NEW_FILE} or ${LEGACY_FILE}) found for this service`);
    }
    if (!hasNew) return { file: LEGACY_FILE, path: legacyPath };
    if (!hasLegacy) return { file: NEW_FILE, path: newPath };

    let stdout;
    try {
        ({ stdout } = await run('docker', ['compose', '-f', newPath, 'ps', '-a', '-q', '--orphans=false'], {
            cwd: serviceDir,
            encoding: 'utf-8',
            timeout: 60000,
        }));
    } catch (error) {
        throw new Error(`Cannot determine active compose file: ${error.message}`);
    }
    return String(stdout).trim().length > 0
        ? { file: NEW_FILE, path: newPath }
        : { file: LEGACY_FILE, path: legacyPath };
}

const firstPort = (ports) => {
    const p = Array.isArray(ports) ? ports[0] : undefined;
    if (p === undefined || p === null) return {};
    if (typeof p === 'object') {
        return { mappingDstIPv4: p.host_ip, mappingDstPort: p.published, mappingSrcPort: p.target };
    }
    const parts = String(p).split('/')[0].split(':');
    if (parts.length >= 3) return { mappingDstIPv4: parts[0], mappingDstPort: parts[1], mappingSrcPort: parts[2] };
    if (parts.length === 2) return { mappingDstPort: parts[0], mappingSrcPort: parts[1] };
    return { mappingSrcPort: parts[0] };
};

/**
 * 從解析後的 compose 取出 image 與網路摘要；網路可為 map、陣列或缺省，
 * external / ipvlan / 沒有 ipv4_address 都能處理，不會因為格式不認得而丟錯。
 */
function describeCompose(doc) {
    const services = (doc && doc.services) || {};
    const serviceName = Object.keys(services)[0];
    const svc = serviceName ? services[serviceName] || {} : {};
    const topNets = (doc && doc.networks) || {};
    const result = {
        service_name: serviceName,
        image: typeof svc.image === 'string' ? svc.image : undefined,
        network: { type: 'unknown' },
    };

    let nets = svc.networks;
    if (Array.isArray(nets)) nets = Object.fromEntries(nets.map((n) => [n, {}]));
    const names = nets && typeof nets === 'object' ? Object.keys(nets) : [];

    if (names.length === 0) {
        if (svc.network_mode) result.network = { type: 'mode', mode: String(svc.network_mode) };
        return result;
    }

    const name = names.find((n) => (topNets[n] || {}).external || (topNets[n] || {}).driver === 'ipvlan') || names[0];
    const conf = nets[name] || {};
    const def = topNets[name] || {};
    const isExternal = Boolean(def.external) || def.driver === 'ipvlan';

    if (isExternal) {
        result.network = {
            type: 'external',
            networkName: name,
            driver: def.driver,
            externalIPv4: conf.ipv4_address,
            externalIPv6: conf.ipv6_address,
        };
    } else {
        const subnet = def.ipam && Array.isArray(def.ipam.config) && def.ipam.config[0] ? def.ipam.config[0].subnet : undefined;
        const seg = typeof subnet === 'string' ? subnet.match(/^(\d+\.\d+)\./) : null;
        result.network = {
            type: 'internal',
            networkName: name,
            ...firstPort(svc.ports),
            internalNetSegment: seg ? seg[1] : undefined,
            internalSubnet: subnet,
            containerIPv4: conf.ipv4_address,
        };
    }
    return result;
}

module.exports = { selectComposeFile, describeCompose, NEW_FILE, LEGACY_FILE };
