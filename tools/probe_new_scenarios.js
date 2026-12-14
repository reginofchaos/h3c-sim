/* 新增 Telnet / SSH / ACL 实验场景回归探针 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = 'C:/Users/Admin/WorkBuddy/岳科院教学工作/h3c-sim';
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dom = new JSDOM(html, {
  url: 'https://localhost/h3c-sim/index.html',
  runScripts: 'outside-only',
  resources: 'usable',
  pretendToBeVisual: true
});
const { window } = dom;
const jsdomErrors = [];
window.addEventListener('error', (e) => jsdomErrors.push('window.error: ' + (e.message || e.error)));
window.addEventListener('jsdomError', (e) => {
  const m = e.message || String(e);
  if (/getContext|Cannot set properties of null|font/i.test(m)) return;
  jsdomErrors.push('jsdomError: ' + m);
});
window.console.error = function () {};

function makeCtx() {
  const base = { font: '12px sans-serif', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, textBaseline: 'alphabetic', textAlign: 'left', globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter' };
  return new Proxy(base, {
    get: function (t, p) {
      if (p === 'canvas') return window.document.createElement('canvas');
      if (p === 'measureText') return function (s) { return { width: String(s == null ? '' : s).length * 7 }; };
      if (p in t) return t[p];
      return function () { return makeCtx(); };
    },
    set: function (t, p, v) { t[p] = v; return true; }
  });
}
window.HTMLCanvasElement.prototype.getContext = function () { return makeCtx(); };

const scripts = [
  'js/core/utils.js', 'js/core/version.js', 'js/core/models.js', 'js/core/state.js', 'js/core/engine.js',
  'js/core/host.js', 'js/core/sim.js',
  'js/cmds/base.js', 'js/cmds/l2.js', 'js/cmds/l3.js', 'js/cmds/route.js', 'js/cmds/wan.js',
  'js/cmds/nat.js', 'js/cmds/acl.js', 'js/cmds/qos.js', 'js/cmds/sec.js', 'js/cmds/nms.js',
  'js/cmds/monitor.js', 'js/cmds/config.js',
  'js/ui/topology.js', 'js/ui/terminal.js', 'js/ui/app.js'
];
scripts.forEach(rel => {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  try { window.eval(code); }
  catch (e) { console.log('[eval FAIL]', rel, e.message); jsdomErrors.push(rel + ': ' + e.message); }
});
if (window.H3C && window.H3C.UI && window.H3C.UI.Terminal && window.H3C.UI.Terminal.setTyping) {
  window.H3C.UI.Terminal.setTyping(false);
}

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}

function main() {
  const H = window.H3C;
  if (!H || !H.Sim || !H.State || !H.Engine) { console.log('H3C 未加载'); process.exit(1); }
  const S = H.State, Sim = H.Sim, E = H.Engine;
  const doc = window.document;

  function applySteps(idx) {
    const spec = H.UI && H.UI.SCENARIOS && H.UI.SCENARIOS[idx];
    if (!spec) return;
    (spec.config || []).forEach(function (g) {
      const d = dev(g.dev);
      if (!d) return;
      const sess = S.getSession(d.id);
      (g.cmds || []).forEach(function (cmd) { E.exec(d, sess, cmd); });
    });
    Sim.invalidate();
  }
  function load(idx, configured) {
    const stale = doc.querySelector('#scn-menu');
    if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
    const btn = doc.querySelector('[data-act="scenario"]');
    if (!btn) return false;
    btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const item = doc.querySelector('.scn-item[data-i="' + idx + '"]');
    if (!item) return false;
    item.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    if (configured !== false) applySteps(idx);
    Sim.invalidate();
    return true;
  }
  function dev(name) {
    return (S.S.devices || []).filter(d => (d.cfg && d.cfg.hostname ? d.cfg.hostname : d.name) === name)[0];
  }
  function run(d, cmd) {
    const sess = S.getSession(d.id);
    const r = E.exec(d, sess, cmd);
    return { out: String((r && r.out) || ''), r: r };
  }
  function connect(d, cmd, password) {
    const sess = S.getSession(d.id);
    const open = run(d, cmd);
    const stage = sess && sess.connect && sess.connect.state;
    const auth = password ? run(d, password) : { out: '' };
    return { open: open, stage: stage, auth: auth, sess: sess };
  }

  console.log('=== 场景菜单 ===');
  ok(load(12), '场景菜单包含 Telnet 实验（索引 12）');
  doc.querySelector('[data-act="scenario"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  const menu = doc.querySelector('#scn-menu');
  const items = menu ? menu.querySelectorAll('.scn-item').length : 0;
  ok(items >= 16, '场景菜单至少包含 16 个场景', 'items=' + items);
  ['Telnet 远程登录实验', 'SSH 安全登录实验', '基本 ACL 限制 VTY 登录实验', '高级 ACL 业务流量过滤实验'].forEach(function (name, i) {
    ok(load(12 + i), '可加载场景 ' + (12 + i) + '：' + name);
    const info = doc.querySelector('#scenario') ? doc.querySelector('#scenario').textContent : '';
    ok(info.indexOf(name) >= 0, '实验说明区显示场景名：' + name);
    ok(/目标|实验目标/.test(info) && /步骤|实验步骤/.test(info) && /预期|预期结果/.test(info), '实验说明包含目标/步骤/预期：' + name);
  });

  console.log('\n=== 全部 16 个场景默认未预配置 ===');
  for (let i = 0; i < 16; i++) {
    ok(load(i, false), '场景 ' + i + ' 可加载且不自动下发配置');
    const t = doc.querySelector('#scn-info') ? doc.querySelector('#scn-info').textContent : '';
    ok(/尚未预配置/.test(t), '场景 ' + i + ' 说明含未预配置提示');
    const spec = H.UI.SCENARIOS[i];
    const rendered = doc.querySelectorAll('#scn-info .scn-step').length;
    ok(rendered === (spec.steps || []).length, '场景 ' + i + ' 步骤数量与说明一致', 'rendered=' + rendered + ', expect=' + (spec.steps || []).length);
    ok(doc.querySelectorAll('#scn-info .scn-cmds').length > 0, '场景 ' + i + ' 提供命令块');
    ok(!doc.querySelector('#scn-info [data-scn-act]'), '场景 ' + i + ' 无执行按钮');
  }

  console.log('\n=== 默认未配置与逐步执行 ===');
  ok(load(12, false), '加载 Telnet 场景但不自动配置');
  let rawPC = dev('PC1'), rawR = dev('R1');
  ok(!!rawPC && !!rawR, '未配置场景仍已创建设备与链路');
  ok(!(rawPC.cfg.ifaces['GE0/1'] && rawPC.cfg.ifaces['GE0/1'].ip), 'PC1 初始未配置 IP');
  ok(!(rawR.cfg.ifaces['GE0/0'] && rawR.cfg.ifaces['GE0/0'].ip), 'R1 初始未配置接口 IP');
  ok(!rawR.cfg.vty || !rawR.cfg.vty.password, 'R1 初始未配置 VTY 认证口令');
  const infoText = doc.querySelector('#scn-info').textContent;
  ok(/尚未预配置/.test(infoText), '实验说明提示设备尚未预配置');
  ok(/实验步骤与配置命令/.test(infoText), '实验说明提供步骤与命令');
  ok(doc.querySelectorAll('#scn-info .scn-step').length === H.UI.SCENARIOS[12].steps.length, '步骤块数量正确');
  ok(doc.querySelectorAll('#scn-info .scn-cmds').length > 0, '步骤中含具体命令');
  ok(doc.querySelectorAll('#scn-info .scn-verify').length > 0, '步骤中含验证提示');
  ok(!doc.querySelector('#scn-info [data-scn-act]'), '说明区无执行按钮/进度控件');
  const firstStep = H.UI.SCENARIOS[12].steps[1];
  (firstStep.cmds || []).forEach(function (cmd) { run(rawPC, cmd); });
  ok(!!rawPC.cfg.ifaces['GE0/1'] && !!rawPC.cfg.ifaces['GE0/1'].ip, '按说明手动执行第一步后 PC1 IP 已配置');

  console.log('\n=== Telnet 场景行为 ===');
  ok(load(12), '重载 Telnet 场景');
  let pc1 = dev('PC1'), r1 = dev('R1');
  ok(!!pc1 && !!r1, 'Telnet 场景包含 PC1 与 R1');
  let ping = run(pc1, 'ping 192.168.1.1').out;
  ok(/5 packet\(s\) received|0\.00% packet loss/.test(ping), 'PC1 可 ping 通 R1 管理地址', ping.slice(0, 160));
  let c = connect(pc1, 'telnet 192.168.1.1', '123456');
  ok(c.stage === 'pass', 'telnet 进入密码认证阶段', 'stage=' + c.stage);
  ok(c.sess.connect && c.sess.connect.state === 'shell', '密码正确后进入远端 shell');
  let du = run(pc1, 'display users').out;
  ok(/VTY/.test(du) && /192\.168\.1\.10/.test(du), 'display users 显示 VTY 会话及 PC1 地址', du.slice(0, 200));
  run(pc1, 'quit');
  ok(!S.getSession(pc1.id).connect, 'quit 断开 telnet 连接');

  console.log('\n=== SSH 场景行为 ===');
  ok(load(13), '重载 SSH 场景');
  pc1 = dev('PC1'); r1 = dev('R1');
  ok(!!pc1 && !!r1, 'SSH 场景包含 PC1 与 R1');
  c = connect(pc1, 'ssh admin@192.168.1.1', '123456');
  ok(c.stage === 'pass', 'ssh 进入密码认证阶段', 'stage=' + c.stage);
  ok(c.sess.connect && c.sess.connect.state === 'shell', 'SSH 密码正确后进入远端 shell');
  let ds = run(pc1, 'display ssh server session').out;
  ok(/SSH/.test(ds) && /192\.168\.1\.10/.test(ds), 'display ssh server session 显示 SSH 会话', ds.slice(0, 220));
  run(pc1, 'quit');
  ok(!S.getSession(pc1.id).connect, 'quit 断开 SSH 连接');

  console.log('\n=== 基本 ACL 场景行为 ===');
  ok(load(14), '重载基本 ACL 场景');
  pc1 = dev('PC1'); r1 = dev('R1');
  let pc2 = dev('PC2');
  ok(!!pc1 && !!pc2 && !!r1, '基本 ACL 场景包含 PC1、PC2、R1');
  ok(r1.cfg.acl[2000] && r1.cfg.acl[2000].rules.length === 2, 'R1 已创建 ACL 2000 且含 2 条规则');
  ok(r1.cfg.vty && r1.cfg.vty.aclIn === 2000, 'ACL 2000 已应用到 VTY 入方向');
  c = connect(pc1, 'telnet 192.168.1.1', '123456');
  ok(c.sess.connect && c.sess.connect.state === 'shell', 'ACL 允许 PC1 telnet 登录');
  run(pc1, 'quit');
  let denied = run(pc2, 'telnet 192.168.1.1');
  ok(!S.getSession(pc2.id).connect, 'ACL 拒绝 PC2 telnet 登录', denied.out.slice(0, 200));
  run(r1, 'system-view');
  run(r1, 'user-interface vty 0 4');
  run(r1, 'undo acl 2000 inbound');
  run(r1, 'return');
  ok(r1.cfg.vty.aclIn == null, '撤销 VTY ACL 后引用被清空');
  c = connect(pc2, 'telnet 192.168.1.1', '123456');
  ok(c.sess.connect && c.sess.connect.state === 'shell', '撤销 ACL 后 PC2 可正常登录');
  run(pc2, 'quit');

  console.log('\n=== 高级 ACL 场景行为 ===');
  ok(load(15), '重载高级 ACL 场景');
  pc1 = dev('PC1'); pc2 = dev('PC2'); r1 = dev('R1');
  ok(!!pc1 && !!pc2 && !!r1, '高级 ACL 场景包含 PC1、PC2、R1');
  ok(r1.cfg.acl[3000] && r1.cfg.acl[3000].rules.length === 2, 'R1 已创建 ACL 3000 且含 2 条规则');
  ok(r1.cfg.ifaces['GE0/0'] && r1.cfg.ifaces['GE0/0'].aclIn === 3000, 'ACL 3000 已应用到 GE0/0 入方向');
  const pingR1 = Sim.ping(pc1, '192.168.1.1', { count: 2 });
  ok(pingR1.ok === true, 'ACL 生效时 PC1 仍能 ping 通 R1（permit ip）', JSON.stringify(pingR1));
  const blocked = connect(pc1, 'telnet 192.168.1.1', '123456');
  ok(!S.getSession(pc1.id).connect, 'ACL 生效时 PC1 无法 telnet 到 R1', blocked.open.out.slice(0, 200));
  const allowed = connect(pc2, 'telnet 192.168.1.1', '123456');
  ok(allowed.sess.connect && allowed.sess.connect.state === 'shell', 'ACL 生效时 PC2 仍可 telnet 到 R1');
  run(pc2, 'quit');
  run(r1, 'system-view');
  run(r1, 'interface GE0/0');
  run(r1, 'undo packet-filter 3000 inbound');
  run(r1, 'return');
  ok(r1.cfg.ifaces['GE0/0'].aclIn == null, '撤销接口 ACL 后引用被清空');
  const restored = connect(pc1, 'telnet 192.168.1.1', '123456');
  ok(restored.sess.connect && restored.sess.connect.state === 'shell', '撤销 ACL 后 PC1 恢复 telnet 登录');
  run(pc1, 'quit');

  console.log('\n================ 汇总 ================');
  console.log('PASS: ' + pass + '   FAIL: ' + fail);
  const realErr = jsdomErrors.filter(e => !/getContext|font/i.test(e));
  if (realErr.length) { console.log('运行时错误：'); realErr.slice(0, 15).forEach(e => console.log('  ' + e)); }
  else console.log('运行时错误：无');
  process.exitCode = (fail || realErr.length) ? 1 : 0;
}

setTimeout(main, 300);
