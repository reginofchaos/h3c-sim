/* 回归：ACL display this 显示完整 rule / undo acl 删除 / 终端字体缩放按钮（仅影响终端区域） */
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

var pass = 0, fail = 0;
function ok(cond, msg, extra) { if (cond) { pass++; console.log('  PASS ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra ? ' → ' + extra : '')); } }
var H = window.H3C, S = H.State, E = H.Engine, doc = window.document;

function main() {
/* ===== ACL ===== */
console.log('\n=== ACL display this ===');
S.clearAll();
var sw = S.addDevice('S5130-28S-EI', 'SW1', 0, 0);
var sess = S.getSession(sw.id);
function ex(cmd) { return E.exec(sw, sess, cmd); }
ex('system-view');
ex('acl basic 2000');
ex('rule 5 permit source 192.168.1.0 0.0.0.255');
ex('rule 10 deny source 10.0.0.0 0.0.0.255');
var d = ex('display this').out;
ok(/acl basic 2000/.test(d), 'display this 显示 acl basic 2000');
ok(/rule 5 permit source 192\.168\.1\.0 0\.0\.0\.255/.test(d), 'rule 5 显示完整匹配条件（不再只有动作）', d);
ok(/rule 10 deny source 10\.0\.0\.0 0\.0\.0\.255/.test(d), 'rule 10 显示完整匹配条件', d);
ex('quit');
ex('acl advanced 3000');
ex('rule 5 permit ip source 1.1.1.0 0.0.0.255 destination 2.2.2.0 0.0.0.255');
var d2 = ex('display this').out;
ok(/acl advanced 3000/.test(d2), 'advanced ACL 标题正确（不再硬编码 basic）', d2);
ok(/destination 2\.2\.2\.0/.test(d2), 'advanced rule 显示目的地址', d2);
var da = ex('display acl 2000').out;
ok(/rule 5 permit source 192\.168\.1\.0 0\.0\.0\.255/.test(da), 'display acl 2000 与 display this 输出一致（含完整匹配条件）', da);
ok(/rule 10 deny source 10\.0\.0\.0/.test(da), 'display acl 2000 显示 rule 10');
ex('return'); ex('system-view');

console.log('\n=== undo acl 删除 ===');
['undo acl basic 2000', 'undo acl advanced 3000', 'undo acl 2000', 'undo acl number 3000'].forEach(function (cmd, i) {
  var id = (i % 2 === 0) ? 2000 : 3000;
  // 确保存在
  if (!sw.cfg.acl[id]) sw.cfg.acl[id] = { id: id, type: id < 3000 ? 'basic' : 'advanced', rules: [{ id: 5, action: 'permit' }], step: 5 };
  var r = ex(cmd);
  ok(!r.err && sw.cfg.acl[id] === undefined, cmd + ' 成功删除 ACL ' + id, r.out);
});
// 引用清理
sw.cfg.acl[2000] = { id: 2000, type: 'basic', rules: [], step: 5 };
sw.cfg.ifaces['GE1/0/1'].aclIn = 2000;
var rdel = ex('undo acl basic 2000');
ok(!rdel.err && sw.cfg.ifaces['GE1/0/1'].aclIn === null, '删除 ACL 同时清理接口 packet-filter 引用');

/* ===== 终端字体缩放按钮 ===== */
console.log('\n=== 终端字体缩放按钮 ===');
['term-font-out', 'term-font-in', 'term-font-reset', 'term-font-label'].forEach(function (id) {
  ok(!!doc.getElementById(id), '存在 ' + id + ' 按钮/标签');
});
var term = doc.getElementById('terminal');
function termFs() { return term.style.getPropertyValue('--term-fs'); }
function click(id) { doc.getElementById(id).dispatchEvent(new window.MouseEvent('click', { bubbles: true })); }
var before = termFs();
click('term-font-in');
var afterIn = termFs();
ok(parseFloat(afterIn) > parseFloat(before || '12.5'), 'A+ 放大终端字号 ' + before + ' → ' + afterIn);
click('term-font-out'); click('term-font-out');
var afterOut = termFs();
ok(parseFloat(afterOut) < parseFloat(afterIn), 'A- 缩小终端字号 ' + afterIn + ' → ' + afterOut);
click('term-font-reset');
ok(termFs() === '12.5px' || parseFloat(termFs()) === 12.5, '重置恢复默认 12.5px（当前 ' + termFs() + '）');
ok(/12\.5px/.test(doc.getElementById('term-font-label').textContent), '标签显示当前字号');
// 只影响终端区域：body / stage 上没有任何 --term-fs 或 zoom 被改动
ok(!doc.body.style.getPropertyValue('--term-fs'), '--term-fs 只设在 #terminal，未污染 body');
ok(!doc.body.style.zoom && !doc.getElementById('stage').style.zoom, '页面整体 zoom 未被改动');
// 上下限
for (var i = 0; i < 40; i++) click('term-font-in');
ok(parseFloat(termFs()) <= 24, '放大有上限 24px（当前 ' + termFs() + '）');
for (var i = 0; i < 60; i++) click('term-font-out');
ok(parseFloat(termFs()) >= 9, '缩小有下限 9px（当前 ' + termFs() + '）');

console.log('\n结果: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
}

// jsdom 异步派发 DOMContentLoaded → app.js 的 init() 绑定字体按钮，等待后再跑
setTimeout(main, 300);
