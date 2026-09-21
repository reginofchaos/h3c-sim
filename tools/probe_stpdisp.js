/* 1.9.4 回归：display stp 逐端口输出修复
 * 修复前：只显示一个硬编码假端口 "Port28(GigabitEthernet1/0/1)"
 * 修复后：每个参与 STP 的端口各输出一段真实状态（角色/状态/优先级/cost/指定桥）
 */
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
var sw3 = S.addDevice('S5130-28S-EI', 'SW3', 150, 220);
var pc = S.addDevice('PC', 'PC1', -250, 0);
S.addLink(sw1.id, 'GE1/0/1', sw2.id, 'GE1/0/1');
S.addLink(sw1.id, 'GE1/0/2', sw3.id, 'GE1/0/1');
S.addLink(sw2.id, 'GE1/0/2', sw3.id, 'GE1/0/2');
S.addLink(sw1.id, 'GE1/0/3', pc.id, 'GE0/1');

// 用 CLI 设优先级，制造确定的根桥（4096 < 8192 < 32768）
function sysExec(dev, cmds) {
  var sess = S.getSession(dev.id);
  E.exec(dev, sess, 'system-view');
  cmds.forEach(function (c) { E.exec(dev, sess, c); });
  E.exec(dev, sess, 'return');
}
sysExec(sw1, ['stp priority 4096']);
sysExec(sw2, ['stp priority 8192']);

function portBlocks(out) { return out.match(/----\[Port\d+\([^)]+\)\]\[\w+\]----/g) || []; }
function dispStp(dev) { return E.exec(dev, S.getSession(dev.id), 'display stp').out; }

console.log('\n=== SW1（根桥 4096）display stp ===');
var o1 = dispStp(sw1);
var b1 = portBlocks(o1);
console.log(o1.split('\n').filter(function (l) { return /----\[|Port Role|Port Cost/.test(l); }).join('\n'));
ok(b1.length === 3, 'SW1 输出 3 个端口块（1/0/1、1/0/2 trunk + 1/0/3 接 PC）', '实际 ' + b1.length + ': ' + b1.join(' | '));
ok(/----\[Port1\(GigabitEthernet1\/0\/1\)\]/.test(o1), '端口块标题 Port1(GigabitEthernet1/0/1) 正确');
ok(/----\[Port3\(GigabitEthernet1\/0\/3\)\]/.test(o1), '端口块标题 Port3(GigabitEthernet1/0/3) 正确');
ok(!/Port28/.test(o1), '不再出现错误的 "Port28" 标签');
ok(!/Ten-GigabitEthernet/.test(o1), '未连接的 XGE 口不显示（真机只显示 UP 端口）');
ok((o1.match(/CIST Designated Port/g) || []).length === 3, '根桥 3 口全部为 CIST Designated Port');
ok(!/CIST Alternate Port/.test(o1), '根桥无 Alternate 端口');
ok(/Desg\. Bridge\/Port   :4096\./.test(o1), '根桥端口的指定桥是自身 4096');
ok(/Config=auto \/ Active=4/.test(o1), 'GE 口 Active cost=4');
ok(!/Ten-GigabitEthernet/.test(o1), '无 XGE 口则无 Active=2 段');

console.log('\n=== SW3（默认 32768）display stp ===');
var o3 = dispStp(sw3);
var b3 = portBlocks(o3);
console.log(o3.split('\n').filter(function (l) { return /----\[|Port Role|Desg\. Bridge/.test(l); }).join('\n'));
ok(b3.length === 2, 'SW3 输出 2 个端口块', '实际 ' + b3.length);
ok(/----\[Port1\(GigabitEthernet1\/0\/1\)\]\[(FORWARDING|DISCARDING)\]----/.test(o3), 'SW3 Port1 块正常');
ok(/CIST Root Port/.test(o3), 'SW3 有一个根端口（CIST Root Port）');
ok(/CIST Alternate Port/.test(o3), 'SW3 有一个阻塞端口（CIST Alternate Port）');
ok(/\[DISCARDING\]----/.test(o3), '阻塞端口状态为 DISCARDING');
ok(/Desg\. Bridge\/Port   :(4096|8192)\./.test(o3), 'SW3 非指定端口的指定桥指向 SW1/SW2（4096/8192）');

console.log('\n=== PC 端口与 route 模式口不参与 ===');
var o2 = dispStp(sw2);
ok(portBlocks(o2).length === 2, 'SW2 只显示 2 个已连接端口块（PC 侧端口不在交换机输出中）', '实际 ' + portBlocks(o2).length);
var st = Sim.stpState()[sw1.id];
ok(st && st['GE1/0/3'] && st['GE1/0/3'].desg === sw1.id, 'stpState 端口条目含 desg 字段（边界口=自身）');

console.log('\n结果: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
