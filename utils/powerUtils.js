const path = require('path');
const { selectComposeFile } = require('./composeUtils');

const ALLOWED = Object.freeze(['start', 'stop', 'restart']);
const inflight = new Set();

/**
 * 執行電源操作。只允許 start/stop/restart；down 會移除網路，讓停掉的舊容器無法再啟動、破壞回滾，一律拒絕。
 * 以服務為單位上鎖；用 execFile 傳參數陣列，不經過 shell。
 *
 * @returns {Promise<{success: boolean, message: string, status: number}>} status 為建議的 HTTP 狀態碼
 */
async function runPowerAction(action, serviceName, serviceDir, deps = {}) {
    const act = typeof action === 'string' ? action.toLowerCase() : '';
    if (act === 'down') {
        return {
            success: false,
            status: 400,
            message: 'Action "down" is not supported: it removes the network and breaks rollback of stopped legacy containers. Use stop instead.',
        };
    }
    if (!ALLOWED.includes(act)) {
        return { success: false, status: 400, message: `Invalid action. Supported: ${ALLOWED.join(', ')}` };
    }
    if (inflight.has(serviceName)) {
        return { success: false, status: 409, message: `Another power action is already in progress for this service.` };
    }
    inflight.add(serviceName);
    try {
        const selected = await (deps.select || selectComposeFile)(serviceDir, deps);
        let run = deps.execFile;
        if (!run) {
            const { promisify } = require('util');
            run = promisify(require('child_process').execFile);
        }
        await run('docker', ['compose', '-f', selected.path, act], {
            cwd: serviceDir,
            encoding: 'utf-8',
            timeout: 5 * 60 * 1000,
        });
        return { success: true, status: 200, message: `${act} completed using ${path.basename(selected.path)}.` };
    } catch (error) {
        console.error(`Power action ${act} failed for "${serviceName}": ${error.message}`);
        return { success: false, status: 500, message: `Error during ${act}: ${String(error.message).slice(0, 300)}` };
    } finally {
        inflight.delete(serviceName);
    }
}

module.exports = { runPowerAction, ALLOWED };
