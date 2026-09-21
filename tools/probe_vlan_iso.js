/* VLAN 隔离复现探针：加载用户工程 vlan测试.json，复现 PC1(vlan10) <-> PC2(vlan1) 的 ping 结果
 * 用法：node tools/probe_vlan_iso.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = 'C:/Users/Admin/WorkBuddy/岳科院教学工作/h3c-sim';
const PROJ = 'C:/Users/Admin/Desktop/vlan测试.json';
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
window.console.error = function () { /* 静音 */ };
function makeCtx() {
  var base = { font: '12px sans-serif' };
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
  'js/cmds/base.js', 'js/cmds/l2.js', 'js/cmds/l3.js', 'js/cmds/route.js',
  'js/cmds/wan.js',
  'js/cmds/nat.js',
  'js/cmds/acl.js', 'js/cmds/qos.js', 'js/cmds/sec.js', 'js/cmds/nms.js',
  'js/cmds/monitor.js', 'js/cmds/config.js',
  'js/ui/topology.js', 'js/ui/terminal.js', 'js/ui/app.js'
];
scripts.forEach(rel => {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  try { window.eval(code); }
  catch (e) { console.log('[eval FAIL]', rel, e.message); jsdomErrors.push(rel + ': ' + e.message); }
});

function run() {
  const H = window.H3C;
  if (!H || !H.Sim || !H.State) { console.log('H3C 未加载'); process.exit(1); }
  const S = H.State, Sim = H.Sim;

  const data = JSON.parse(fs.readFileSync(PROJ, 'utf8'));
  S.clearAll();
  S.loadData(data);
  Sim.invalidate();

  // 打印拓扑端口 VLAN
  console.log('=== 拓扑端口 VLAN ===');
  S.S.devices.forEach(function (dev) {
    const role = dev.type === 'pc' ? 'PC' : 'SW';
    const ip = devIp(dev);
    console.log(role, dev.name, '| l3=' + dev.l3, '| ip=' + (ip || '-'));
    S.S.links.filter(function (l) { return l.a.dev === dev.id || l.b.dev === dev.id; }).forEach(function (l) {
      var me = l.a.dev === dev.id ? l.a : l.b;
      var peer = l.a.dev === dev.id ? l.b : l.a;
      var pd = S.getDevice(peer.dev);
      var f = dev.cfg.ifaces[me.port];
      console.log('   ' + me.port + ' (' + (f ? f.linkType + '/vlan' + f.accessVlan + '/pvid' + f.pvid : '?') + ')  <->  ' + pd.name + ':' + peer.port);
    });
  });

  // 找两台 PC
  const pcs = S.S.devices.filter(function (d) { return d.type === 'pc'; });
  if (pcs.length < 2) { console.log('PC 不足 2 台'); process.exit(1); }
  const pcA = pcs[0], pcB = pcs[1];
  const ipA = devIp(pcA), ipB = devIp(pcB);
  console.log('\n=== ping 复现 ===');
  console.log('PC A =', pcA.name, ipA, '| PC B =', pcB.name, ipB);

  const r1 = Sim.ping(pcA, ipB, { count: 4 });
  console.log('\n--- ping ' + ipB + ' from ' + pcA.name + ' (' + ipA + ') ---');
  console.log(r1.out);
  console.log('[结果] ok=' + r1.ok + ' | reason=' + (r1.path && r1.path.reason) + ' | backReason=' + r1.backReason);

  const r2 = Sim.ping(pcB, ipA, { count: 4 });
  console.log('\n--- ping ' + ipA + ' from ' + pcB.name + ' (' + ipB + ') ---');
  console.log(r2.out);
  console.log('[结果] ok=' + r2.ok + ' | reason=' + (r2.path && r2.path.reason) + ' | backReason=' + r2.backReason);

  // 检查 PC 端口 mode（route/bridge）
  console.log('\n=== PC 端口 mode ===');
  pcs.forEach(function (pc) {
    var f = pc.cfg.ifaces[Object.keys(pc.cfg.ifaces)[0]];
    console.log(pc.name, 'port mode=' + f.mode + ' linkType=' + f.linkType + ' accessVlan=' + f.accessVlan);
  });

  // 正向对照：把两台 PC 都放进 vlan10，且互联链路改 trunk 放行 vlan10 —— 此时应当能通
  console.log('\n=== 正向对照（同 VLAN10 + trunk 互联，应可通）===');
  var d2 = JSON.parse(fs.readFileSync(PROJ, 'utf8'));
  // SW1-2 -> vlan10 (已是), SW2-2 -> vlan10
  devById(d2, 'dev_okk7bpu').cfg.ifaces['GE1/0/2'].accessVlan = 10;
  devById(d2, 'dev_okk7bpu').cfg.ifaces['GE1/0/2'].pvid = 10;
  devById(d2, 'dev_okk7bpu').cfg.ifaces['GE1/0/2'].permitVlans = [10];
  // 互联链路改 trunk 放行 1,10
  ['dev_s2xc6of', 'dev_okk7bpu'].forEach(function (did) {
    var f = devById(d2, did).cfg.ifaces['GE1/0/1'];
    f.linkType = 'trunk'; f.accessVlan = 1; f.pvid = 1; f.permitVlans = [1, 10]; f.untaggedVlans = [1];
  });
  S.clearAll(); S.loadData(d2); Sim.invalidate();
  var pcs2 = S.S.devices.filter(function (d) { return d.type === 'pc'; });
  var r3 = Sim.ping(pcs2[0], devIp(pcs2[1]), { count: 4 });
  console.log('ping ' + devIp(pcs2[1]) + ' from ' + pcs2[0].name + ':');
  console.log(r3.out);
  console.log('[对照结果] ok=' + r3.ok + ' | reason=' + (r3.path && r3.path.reason));

  // 自 ping 对照：PC ping 自己的 IP（UI 里最常见的误测方式）—— 无论 VLAN 如何都必然成功
  const rSelf = Sim.ping(pcA, ipA, { count: 2 });
  console.log('\n--- [对照] ping 自己的 IP ' + ipA + ' from ' + pcA.name + ' ---');
  console.log(rSelf.out.split('\n').slice(0, 3).join('\n'));
  console.log('[自ping结果] ok=' + rSelf.ok + ' | hops=' + (rSelf.path && rSelf.path.hops ? rSelf.path.hops.length : '?'));

  if (jsdomErrors.length) {
    console.log('\n=== jsdom 错误 ===');
    jsdomErrors.forEach(e => console.log('  ' + e));
  }
}
function devById(data, id) {
  for (var i = 0; i < data.devices.length; i++) if (data.devices[i].id === id) return data.devices[i];
  return null;
}
function devIp(dev) {
  if (!dev.cfg.ifaces) return null;
  const keys = Object.keys(dev.cfg.ifaces);
  for (var i = 0; i < keys.length; i++) {
    var f = dev.cfg.ifaces[keys[i]];
    if (f && f.ip && f.ip.addr) return f.ip.addr;
  }
  return null;
}
run();
