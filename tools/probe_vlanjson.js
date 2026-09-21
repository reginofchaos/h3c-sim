/* 复现 vlan测试.json 当前拓扑，验证 PC1<->PC2 是否通，并演示正确改法 */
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

function buildCurrent() {
  const H = window.H3C, S = H.State, Sim = H.Sim;
  S.clearAll();
  const sw1 = S.addDevice('S5130-28S-EI', 'SW1', 0, 0);
  const sw2 = S.addDevice('S5130-28S-EI', 'SW2', 0, 200);
  const pc1 = S.addDevice('PC', 'PC1', -200, 0);
  const pc2 = S.addDevice('PC', 'PC2', 200, 200);
  sw1.cfg.stp.enable = false; sw2.cfg.stp.enable = false;
  // 当前 vlan测试.json：SW1-1 trunk pvid=1 permit[10] ; SW2-1 trunk pvid=10 permit[10]
  sw1.cfg.ifaces['GE1/0/1'].linkType = 'trunk'; sw1.cfg.ifaces['GE1/0/1'].accessVlan = 1; sw1.cfg.ifaces['GE1/0/1'].pvid = 1; sw1.cfg.ifaces['GE1/0/1'].permitVlans = [10]; sw1.cfg.ifaces['GE1/0/1'].untaggedVlans = [1];
  sw2.cfg.ifaces['GE1/0/1'].linkType = 'trunk'; sw2.cfg.ifaces['GE1/0/1'].accessVlan = 10; sw2.cfg.ifaces['GE1/0/1'].pvid = 10; sw2.cfg.ifaces['GE1/0/1'].permitVlans = [10]; sw2.cfg.ifaces['GE1/0/1'].untaggedVlans = [1];
  // 主机口 access vlan10
  sw1.cfg.ifaces['GE1/0/2'].linkType = 'access'; sw1.cfg.ifaces['GE1/0/2'].accessVlan = 10; sw1.cfg.ifaces['GE1/0/2'].pvid = 10; sw1.cfg.ifaces['GE1/0/2'].permitVlans = [10];
  sw2.cfg.ifaces['GE1/0/2'].linkType = 'access'; sw2.cfg.ifaces['GE1/0/2'].accessVlan = 10; sw2.cfg.ifaces['GE1/0/2'].pvid = 10; sw2.cfg.ifaces['GE1/0/2'].permitVlans = [10];
  S.addLink(sw1.id, 'GE1/0/1', sw2.id, 'GE1/0/1');
  S.addLink(sw1.id, 'GE1/0/2', pc1.id, 'GE0/1');
  S.addLink(sw2.id, 'GE1/0/2', pc2.id, 'GE0/1');
  function setPc(pc, a) { var f = pc.cfg.ifaces['GE0/1']; f.mode = 'route'; f.linkType = 'access'; f.accessVlan = 1; f.pvid = 1; f.permitVlans = [1]; f.ip = { addr: a, mask: '255.255.255.0' }; }
  setPc(pc1, '192.168.1.1'); setPc(pc2, '192.168.1.2');
  Sim.invalidate();
  return { H, S, Sim, pc1, pc2 };
}

function show(label, t) {
  console.log('\n=== ' + label + ' ===');
  let r = t.Sim.ping(t.pc1, '192.168.1.2', { count: 2 });
  console.log('PC1 -> PC2:', r.ok ? '通' : '不通', '| fwdReason=' + (r.path && r.path.reason), '| backReason=' + r.backReason);
  r = t.Sim.ping(t.pc2, '192.168.1.1', { count: 2 });
  console.log('PC2 -> PC1:', r.ok ? '通' : '不通', '| fwdReason=' + (r.path && r.path.reason), '| backReason=' + r.backReason);
}

function main() {
  console.log('版本 AB.version =', (window.AB && window.AB.version) || (window.H3C && window.H3C.AB && window.H3C.AB.version) || '?');
  show('当前 vlan测试.json：SW1-1 trunk pvid=1 <-> SW2-1 trunk pvid=10', buildCurrent());

  // 正确改法：把 SW1-1 的 trunk native vlan 也对齐为 10
  const t2 = buildCurrent();
  t2.S.S.devices.forEach(d => { if (d.name === 'SW1') { d.cfg.ifaces['GE1/0/1'].pvid = 10; d.cfg.ifaces['GE1/0/1'].untaggedVlans = [10]; } });
  t2.Sim.invalidate();
  show('正确改法：SW1-1 也改 pvid=10（两端 native vlan 对齐）', t2);

  // 另一种正确改法：两端 trunk native vlan 都保持 1，但把两台 PC 的 access 口改回 vlan1
  const t3 = buildCurrent();
  ['SW1','SW2'].forEach(n => t3.S.S.devices.forEach(d => { if (d.name === n) { d.cfg.ifaces['GE1/0/2'].accessVlan = 1; d.cfg.ifaces['GE1/0/2'].pvid = 1; d.cfg.ifaces['GE1/0/2'].permitVlans = [1]; } }));
  t3.Sim.invalidate();
  show('另一种改法：PC 口改回 vlan1（与 trunk native vlan 1 对齐）', t3);
}
main();
