/* 1.9.5 回归：Comware V7 两层 STP 开关（全局 stp global enable / 端口 stp enable） */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = 'C:/Users/Admin/WorkBuddy/岳科院教学工作/h3c-sim';
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'https://localhost/h3c-sim/index.html', runScripts: 'outside-only', resources: 'usable', pretendToBeVisual: true });
const { window } = dom;
window.addEventListener('error', () => {});
window.addEventListener('jsdomError', () => {});
window.console.error = function () {};
function makeCtx() { var b = { font: '12px sans-serif' }; return new Proxy(b, { get: function (t, p) { if (p === 'canvas') return window.document.createElement('canvas'); if (p === 'measureText') return function (s) { return { width: String(s == null ? '' : s).length * 7 }; }; if (p in t) return t[p]; return function () { return makeCtx(); }; }, set: function (t, p, v) { t[p] = v; return true; } }); }
window.HTMLCanvasElement.prototype.getContext = function () { return makeCtx(); };
['js/core/utils.js','js/core/version.js','js/core/models.js','js/core/state.js','js/core/engine.js','js/core/host.js','js/core/sim.js','js/cmds/base.js','js/cmds/l2.js','js/cmds/l3.js','js/cmds/route.js','js/cmds/wan.js','js/cmds/nat.js','js/cmds/acl.js','js/cmds/qos.js','js/cmds/sec.js','js/cmds/nms.js','js/cmds/monitor.js','js/cmds/config.js','js/ui/topology.js','js/ui/terminal.js','js/ui/app.js'].forEach(rel => { try { window.eval(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch (e) { console.log('[eval FAIL]', rel, e.message); } });

var H = window.H3C, S = H.State, E = H.Engine, Sim = H.Sim;
var pass = 0, fail = 0;
function ok(cond, msg, extra) { if (cond) { pass++; console.log('  PASS ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra ? ' → ' + extra : '')); } }

S.clearAll();
var sw1 = S.addDevice('S5130-28S-EI', 'SW1', 0, 0);
var sw2 = S.addDevice('S5130-28S-EI', 'SW2', 300, 0);
var pc = S.addDevice('PC', 'PC1', -250, 0);
S.addLink(sw1.id, 'GE1/0/1', sw2.id, 'GE1/0/1');
S.addLink(sw1.id, 'GE1/0/2', sw2.id, 'GE1/0/2');   // 双链路制造环路
S.addLink(sw1.id, 'GE1/0/3', pc.id, 'GE0/1');
var sess = S.getSession(sw1.id);
function ex(dev, cmd) { return E.exec(dev, S.getSession(dev.id), cmd); }

console.log('\n=== 一、出厂默认：全局 STP 开启（真机 factory default）===');
ok(sw1.cfg.stp.enable === true, '新建交换机全局 STP 默认开启');

console.log('\n=== 二、undo stp global enable（V7 整机关 STP）===');
ex(sw1, 'system-view');
var r1 = ex(sw1, 'undo stp global enable');
ok(!r1.err, 'undo stp global enable 不报错', r1.err ? r1.out : '');
ok(sw1.cfg.stp.enable === false, '全局开关被关闭');
var d1 = ex(sw1, 'display stp');
ok(/Protocol Status\s+:disabled/.test(d1.out), 'display stp 显示 Protocol Status :disabled', d1.out.slice(0, 60));
// 全局关闭后，即使端口 stpEnable 仍为 true，本机端口也不参与 STP 计算
ok(sw1.cfg.ifaces['GE1/0/1'].stpEnable === true, '端口级 stpEnable 仍为 true（未被连坐修改）');
var st1 = Sim.stpState()[sw1.id] || {};
ok(Object.keys(st1).length === 0, '全局关闭后本机不再产生任何 STP 端口状态', JSON.stringify(st1));

console.log('\n=== 三、stp global enable 恢复全局 ===');
var r2 = ex(sw1, 'stp global enable');
ok(!r2.err, 'stp global enable 不报错', r2.err ? r2.out : '');
ok(sw1.cfg.stp.enable === true, '全局开关恢复');
Sim.invalidate();
var st2 = Sim.stpState()[sw1.id] || {};
ok(Object.keys(st2).length >= 3, '恢复后 STP 重新计算端口状态', '端口数 ' + Object.keys(st2).length);

console.log('\n=== 四、端口级 stp enable / undo stp enable（接口视图）===');
ex(sw1, 'interface GE1/0/1');
var r3 = ex(sw1, 'undo stp enable');
ok(!r3.err, '接口视图 undo stp enable 不报错', r3.err ? r3.out : '');
ok(sw1.cfg.ifaces['GE1/0/1'].stpEnable === false, 'GE1/0/1 端口级 STP 关闭');
ok(sw1.cfg.stp.enable === true, '全局 STP 不受影响（两层独立）');
var r4 = ex(sw1, 'stp enable');
ok(!r4.err, '接口视图 stp enable 不报错', r4.err ? r4.out : '');
ok(sw1.cfg.ifaces['GE1/0/1'].stpEnable === true, 'GE1/0/1 端口级 STP 恢复');
ex(sw1, 'quit');

console.log('\n=== 五、系统视图 stp enable / undo stp enable（V5 兼容语义）===');
var r5 = ex(sw1, 'undo stp enable');
ok(!r5.err, '系统视图 undo stp enable 不报错（V5 兼容）', r5.err ? r5.out : '');
ok(sw1.cfg.stp.enable === false, '系统视图 undo stp enable 关闭全局');
ex(sw1, 'stp enable');
ok(sw1.cfg.stp.enable === true, '系统视图 stp enable 开启全局');

console.log('\n=== 六、端口级关闭后该端口不参与 STP 计算 ===');
ex(sw1, 'interface GE1/0/2');
ex(sw1, 'undo stp enable');
ex(sw1, 'quit');
Sim.invalidate();
var st3 = Sim.stpState()[sw1.id] || {};
ok(st3['GE1/0/2'] === undefined, '关闭的 GE1/0/2 不再出现在 STP 端口状态中');
ok(st3['GE1/0/1'] !== undefined, '仍开启的 GE1/0/1 正常参与 STP 计算');

console.log('\n结果: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
