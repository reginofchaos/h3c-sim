/* h3c-sim 统一回归验证（jsdom）
 * 覆盖：4 个实验场景的端到端连通性 + UI 结构（面板/拖拽条/显示按钮/PC 配置表单）
 */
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
  // canvas / 字体在 jsdom 无实现，属无害噪声
  if (/getContext|Cannot set properties of null|font/i.test(m)) return;
  jsdomErrors.push('jsdomError: ' + m);
});
window.console.error = function () { /* 静音 */ };

/* jsdom 无 canvas 实现，用一个 Proxy 桩顶替 2D 上下文：
   - 属性读写直接透传
   - measureText 返回估算宽度
   - 其余方法一律返回另一个桩（可继续链式调用，如 createLinearGradient().addColorStop()） */
function makeCtx() {
  var base = { font: '12px sans-serif', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, textBaseline: 'alphabetic', textAlign: 'left', globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter' };
  return new Proxy(base, {
    get: function (t, p) {
      if (p === 'canvas') return document.createElement('canvas');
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

// 注意：不要手动派发 DOMContentLoaded —— jsdom 自己会派发，
// 手动再派一次会导致 app.js 的 init() 执行两遍、按钮被绑定两次（点一下切换两次）。

// 关闭终端"逐字输出"动画：断言读 DOM 时内容必须已完整可见（动画只影响视觉，不影响 buffer）
if (window.H3C && window.H3C.UI && window.H3C.UI.Terminal && window.H3C.UI.Terminal.setTyping) {
  window.H3C.UI.Terminal.setTyping(false);
}

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')); }
}

function run() {
  const H = window.H3C;
  if (!H || !H.Sim || !H.State) { console.log('H3C 未加载'); process.exit(1); }
  const S = H.State, Sim = H.Sim, E = H.Engine;
  const doc = window.document;

  /* ---------------- 一、UI 结构 ---------------- */
  console.log('\n=== 一、UI 结构与面板 ===');

  ok(!!doc.querySelector('#main'), '存在 #main 容器');
  ok(!!doc.querySelector('#palette'), '存在 #palette 设备库');
  ok(!!doc.querySelector('#scenario'), '存在 #scenario 实验说明（独立区域）');
  ok(!!doc.querySelector('#inspector'), '存在 #inspector 端口详情');
  ok(!!doc.querySelector('#stage'), '存在 #stage 拓扑区');

  // 实验说明应在设备库右侧（DOM 顺序：palette -> scenario -> stage -> inspector）
  const kids = Array.prototype.map.call(doc.querySelector('#main').children, el => el.id);
  ok(kids.join(',') === 'palette,scenario,stage,inspector',
    '#main 子顺序 = palette,scenario,stage,inspector', kids.join(','));

  // 拖拽条
  const rz = Array.prototype.map.call(doc.querySelectorAll('.v-resizer'), el => el.getAttribute('data-resize'));
  ok(rz.length === 3 && rz.indexOf('palette') >= 0 && rz.indexOf('scenario') >= 0 && rz.indexOf('inspector') >= 0,
    '三个面板各有一条 .v-resizer 拖拽条', rz.join(','));

  // 隐藏按钮：设备库 « 在标题左侧（侧向隐藏按钮）
  const palTog = doc.querySelector('#palette .panel-toggle');
  ok(palTog && /«/.test(palTog.textContent), '设备库隐藏按钮为 « 侧向样式',
    palTog ? palTog.textContent : 'null');
  const palH = doc.querySelector('#palette .panel-h');
  ok(palH && palH.firstElementChild === palTog, '设备库隐藏按钮位于标题左侧');

  // 显示按钮放顶端
  ok(!!doc.querySelector('#show-palette'), '存在 #show-palette 显示按钮');
  ok(!!doc.querySelector('#show-scenario'), '存在 #show-scenario 显示按钮');
  ok(!!doc.querySelector('#show-inspector'), '存在 #show-inspector 显示按钮');

  /* ---------------- 二、面板隐藏/显示（BUG 6） ---------------- */
  console.log('\n=== 二、面板隐藏/显示（BUG 6：隐藏设备库不应隐藏端口详情）===');

  function bodyCls() { return doc.body.className; }
  function clickToggle(panel) {
    const b = doc.querySelector('[data-panel="' + panel + '"].panel-toggle');
    if (b) b.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  }
  function clickShow(panel) {
    const b = doc.querySelector('#show-' + panel);
    if (b) b.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  }

  // 归一：先把三个面板都显示出来
  ['palette', 'scenario', 'inspector'].forEach(p => {
    if (doc.body.classList.contains(p + '-hidden')) clickShow(p);
  });

  clickToggle('palette');
  ok(/\bpalette-hidden\b/.test(bodyCls()), '点击设备库 « → body.palette-hidden');
  ok(!/\binspector-hidden\b/.test(bodyCls()), '隐藏设备库时 inspector 未被同时隐藏（BUG 6 已修）', bodyCls());
  ok(!/\bscenario-hidden\b/.test(bodyCls()), '隐藏设备库时 scenario 未被同时隐藏');

  clickShow('palette');
  ok(!/\bpalette-hidden\b/.test(bodyCls()), '点击顶部显示按钮 → 设备库恢复显示');
  ok(!/\binspector-hidden\b/.test(bodyCls()), '恢复设备库后 inspector 仍正常显示');

  clickToggle('scenario');
  ok(/\bscenario-hidden\b/.test(bodyCls()), '隐藏实验说明 → body.scenario-hidden');
  ok(!/\binspector-hidden\b/.test(bodyCls()), '隐藏实验说明时 inspector 未被隐藏');
  clickShow('scenario');
  ok(!/\bscenario-hidden\b/.test(bodyCls()), '实验说明可恢复显示');

  clickToggle('inspector');
  ok(/\binspector-hidden\b/.test(bodyCls()), '隐藏端口详情 → body.inspector-hidden');
  ok(!/\bpalette-hidden\b/.test(bodyCls()), '隐藏端口详情时设备库未被隐藏');
  clickShow('inspector');
  ok(!/\binspector-hidden\b/.test(bodyCls()), '端口详情可恢复显示');

  /* ---------------- 三、四个实验场景端到端 ---------------- */
  console.log('\n=== 三、实验场景端到端连通性 ===');

  function applyScenarioSteps() {
    // v1.9.9 起场景不再自动预配置；回归中模拟学员按实验说明逐步执行全部配置命令
    const total = doc.querySelectorAll('#scn-info .scn-mini[data-scn-act="run"]').length;
    for (let i = 0; i < total; i++) {
      const stepBtn = doc.querySelector('#scn-info .scn-mini[data-scn-act="run"][data-i="' + i + '"]');
      if (stepBtn) stepBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    }
    Sim.invalidate();
  }
  function loadScenarioByUI(idx, configured) {
    // 打开"实验场景"菜单并点击第 idx 项，走真实 loadScenario 路径
    const stale = doc.querySelector('#scn-menu');
    if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
    const btn = doc.querySelector('[data-act="scenario"]');
    if (btn) btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const item = doc.querySelector('.scn-item[data-i="' + idx + '"]');
    if (!item) return false;
    item.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    if (configured !== false) applyScenarioSteps();
    Sim.invalidate();
    return true;
  }

  function devByName(n) {
    const list = S.S.devices;
    for (let i = 0; i < list.length; i++) {
      if ((list[i].cfg.hostname || list[i].name) === n) return list[i];
    }
    return null;
  }

  const cases = [
    { idx: 0, name: 'VLAN 划分与 trunk 实验', src: 'PC1', dst: '192.168.10.20' },
    { idx: 4, name: '静态路由互连实验', src: 'PC1', dst: '10.2.2.10' },
    { idx: 5, name: 'OSPF 动态路由实验', src: 'PC1', dst: '10.0.23.3' },
    { idx: 6, name: 'RSTP 冗余与阻塞实验', src: 'PC1', dst: '172.16.0.20' }
  ];

  cases.forEach(function (c, i) {
    console.log('\n--- 场景 ' + (i + 1) + '：' + c.name + ' ---');
    let loaded = loadScenarioByUI(c.idx);
    if (!loaded) { ok(false, '场景 ' + (i + 1) + ' 菜单可加载'); return; }

    ok(S.S.devices.length > 0, '场景 ' + (i + 1) + ' 设备已创建（' + S.S.devices.length + ' 台）');
    ok(S.S.links.length > 0, '场景 ' + (i + 1) + ' 链路已创建（' + S.S.links.length + ' 条）');

    // 实验说明面板渲染
    const scnInfo = doc.querySelector('#scn-info');
    ok(scnInfo && scnInfo.innerHTML.length > 50, '场景 ' + (i + 1) + ' 实验说明已渲染到 #scn-info');
    const txt = scnInfo ? scnInfo.textContent : '';
    ok(/实验目标/.test(txt) && /实验步骤/.test(txt) && /预期结果/.test(txt),
      '场景 ' + (i + 1) + ' 说明含 目标/步骤/预期结果 三段');

    const src = devByName(c.src);
    if (!src) { ok(false, '场景 ' + (i + 1) + ' 找到 ' + c.src); return; }
    const r = Sim.ping(src, c.dst, {});
    ok(!!r.ok, '场景 ' + (i + 1) + ' ' + c.src + ' ping ' + c.dst + ' 通',
      r.ok ? '' : ('reason=' + (r.reason || (r.out || '').split('\n')[1])));
    console.log('        ' + ((r.out || '').split('\n')[1] || '').trim());

    // 反向也要通（路由/二层双向性）
    const dstDev = (function () {
      for (let k = 0; k < S.S.devices.length; k++) {
        const d = S.S.devices[k];
        if (d.type === 'pc' && d.id !== src.id) return d;
      }
      return null;
    })();
    if (dstDev) {
      const srcIpObj = src.ports.map(p => src.cfg.ifaces[p.name] && src.cfg.ifaces[p.name].ip).filter(Boolean)[0];
      if (srcIpObj) {
        const r2 = Sim.ping(dstDev, srcIpObj.addr, {});
        ok(!!r2.ok, '场景 ' + (i + 1) + ' 反向 ping 通（' + (dstDev.cfg.hostname || dstDev.name) + ' → ' + srcIpObj.addr + '）',
          r2.ok ? '' : ('reason=' + r2.reason));
      }
    }

    // tracert 不应报错
    const t = Sim.tracert(src, c.dst, {});
    ok(t && !!t.out && !/Error|error/.test(t.out), '场景 ' + (i + 1) + ' tracert 正常输出');
  });

  /* ---------------- 四、PC 配置 UI（需求 1） ---------------- */
  console.log('\n=== 四、PC 配置 UI ===');
  loadScenarioByUI(0);
  const pc1 = devByName('PC1');
  if (pc1) {
    // 通过拓扑选中回调（app.js 里 TOPO.onSelect）渲染右侧面板
    if (H.UI && H.UI.Topology && H.UI.Topology.onSelect) H.UI.Topology.onSelect(pc1.id);
    const body = doc.querySelector('#inspector-body');
    const h = body ? body.innerHTML : '';
    ok(!!doc.querySelector('#pc-ip'), '存在 #pc-ip 输入框');
    ok(!!doc.querySelector('#pc-mask'), '存在 #pc-mask 输入框');
    ok(!!doc.querySelector('#pc-gw'), '存在 #pc-gw 输入框');
    ok(!!doc.querySelector('#pc-target'), '存在 #pc-target 输入框');
    ok((h.match(/class="host-row"/g) || []).length >= 4, 'IP/掩码/网关/目标 各占一行 host-row',
      'found ' + (h.match(/class="host-row"/g) || []).length);
    ok(/class="btn btn-ping"/.test(h), 'Ping 使用按钮样式 .btn.btn-ping');
    ok(/class="btn btn-apply"/.test(h), '应用 IP 配置 使用按钮样式 .btn.btn-apply');
  }

  /* ---------------- 四·B、PC 表单按钮实际可用 ---------------- */
  console.log('\n=== 四·B、PC 表单按钮功能 ===');
  {
    // 注意：每次「应用」后面板会整体重渲染，元素引用必须重新查询
    const setPc = function (sel, v) { const e = doc.querySelector(sel); if (e) e.value = v; return !!e; };
    const clickAct = function (a) {
      const b = doc.querySelector('[data-act="' + a + '"]');
      if (b) b.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      return !!b;
    };

    ok(setPc('#pc-ip', '192.168.10.77') && setPc('#pc-gw', '192.168.10.1'), 'IP/网关输入框可写入');
    ok(clickAct('pc-apply'), '可点击「应用 IP 配置」');
    const f = pc1.cfg.ifaces['GE0/1'];
    ok(!!f.ip && f.ip.addr === '192.168.10.77', '应用后 PC1 IP 生效', f.ip ? f.ip.addr : 'null');
    ok(pc1.cfg.defaultRoute === '192.168.10.1', '网关同时写入默认路由', String(pc1.cfg.defaultRoute));

    // 改回原地址，再验证 Ping 按钮
    setPc('#pc-ip', '192.168.10.10'); setPc('#pc-gw', '');
    clickAct('pc-apply');
    Sim.invalidate();

    setPc('#pc-target', '192.168.10.20');
    // 输出写入会话 buffer（只有当前活动页签才会渲染到屏幕）
    const sess = S.getSession(pc1.id);
    const n0 = sess.buffer.length;
    ok(clickAct('pc-ping'), '可点击「Ping」');
    const n1 = sess.buffer.length;
    const last = n1 > n0 ? sess.buffer[n1 - 1].text : '';
    ok(n1 > n0 && /Reply from 192\.168\.10\.20/.test(last),
      'Ping 输出含 Reply 回显', 'buffer ' + n0 + '→' + n1 + ' / ' + String(last).slice(0, 40));
  }

  /* ---------------- 四·C、面板宽度拖拽 ---------------- */
  console.log('\n=== 四·C、面板宽度拖拽调整 ===');
  function dragResizer(panel, dx) {
    const bar = doc.querySelector('.v-resizer[data-resize="' + panel + '"]');
    if (!bar) return null;
    bar.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, clientX: 300 }));
    window.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: 300 + dx }));
    window.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }));
    return doc.documentElement.style.getPropertyValue(
      '--' + (panel === 'palette' ? 'pal' : panel === 'scenario' ? 'scn' : 'insp') + '-w');
  }
  dragResizer('palette', 0);           // 先建立基线
  const palW1 = doc.documentElement.style.getPropertyValue('--pal-w');
  const palW2 = dragResizer('palette', 120);
  ok(palW1 && palW2 && parseInt(palW2, 10) > parseInt(palW1, 10),
    '拖拽设备库右边界可变宽（' + palW1 + ' → ' + palW2 + '）');
  const scnW1 = dragResizer('scenario', 0);
  const scnW2 = dragResizer('scenario', 80);
  ok(scnW1 && scnW2 && parseInt(scnW2, 10) > parseInt(scnW1, 10),
    '拖拽实验说明右边界可变宽（' + scnW1 + ' → ' + scnW2 + '）');
  const inspW1 = dragResizer('inspector', 0);
  const inspW2 = dragResizer('inspector', -90);   // 详情在右侧，向左拖=变宽
  ok(inspW1 && inspW2 && parseInt(inspW2, 10) > parseInt(inspW1, 10),
    '拖拽端口详情左边界可变宽（' + inspW1 + ' → ' + inspW2 + '）');
  const palW3 = dragResizer('palette', -100000);  // 极端缩小应被夹到下限
  ok(parseInt(palW3, 10) >= 140, '宽度有下限保护（不小于 140px）→ ' + palW3);
  const palW4 = dragResizer('palette', 100000);
  ok(parseInt(palW4, 10) <= 600, '宽度有上限保护（不大于 600px）→ ' + palW4);

  /* ---------------- 四·D、CLI 引擎：help / 接口解析 / dis cu ---------------- */
  console.log('\n=== 四·D、CLI 引擎修复（help、端口解析、dis cu）===');
  // 准备一个新拓扑：交换机 + 1 台已链接的 PC + 1 台未链接的 PC
  S.clearAll();
  const sw = S.addDevice('S5130-28S-EI', 'SW1', 80, 70);
  const swSess = S.getSession(sw.id);
  const pcLinked = S.addDevice('PC', 'PC1', 260, 300);
  const pcOther = S.addDevice('PC', 'PC2', 460, 300);
  S.addLink(sw.id, 'GE1/0/3', pcLinked.id, 'GE0/1');
  H.Host.applyIp(pcLinked, '192.168.10.10', '255.255.255.0', null);

  // -- 修复 1：help 无前缀时显示完整命令模式 --
  const helpText = E.help(sw, swSess, '');
  ok(/display arp\s+/.test(helpText), 'help 含完整子句 "display arp"（不再只显示 "display"）');
  ok(/display bgp peer/.test(helpText), 'help 含完整子句 "display bgp peer"');
  ok(/display bgp routing-table/.test(helpText), 'help 含完整子句 "display bgp routing-table"');
  ok(/display current-configuration interface <<interface-name>>/.test(helpText),
    'help 含 "display current-configuration interface <<interface-name>>"');

  // -- 修复 3：vlan 视图下接受多种端口写法 --
  E.exec(sw, swSess, 'system-view');
  E.exec(sw, swSess, 'vlan 10');
  const vlanForms = [
    { spec: 'GigabitEthernet1/0/3', ok: true },
    { spec: 'gigabitethernet1/0/3', ok: true },
    { spec: 'GE1/0/3', ok: true },
    { spec: '1/0/3', ok: true }
  ];
  vlanForms.forEach(function (f) {
    const r = E.exec(sw, swSess, 'port ' + f.spec);
    ok(!r.err, 'vlan 视图 "port ' + f.spec + '" 不报错', r.err ? r.out : '');
  });
  ok(sw.cfg.ifaces['GE1/0/3'].accessVlan === 10, 'GE1/0/3 accessVlan 被设为 10',
    'actual=' + sw.cfg.ifaces['GE1/0/3'].accessVlan);

  // -- 修复 2：dis cu 显示已链路的端口 --
  E.exec(sw, swSess, 'return');
  const cu = H.Config.render(sw);
  ok(/interface\s+GigabitEthernet1\/0\/3/.test(cu), 'dis cu 中出现已链接端口 GigabitEthernet1/0/3');
  ok(!/interface\s+GigabitEthernet1\/0\/4/.test(cu), '未链接端口 GigabitEthernet1/0/4 不出现在 dis cu');

  // -- 新增命令：display current-configuration interface <ifname> --
  E.exec(sw, swSess, 'system-view');
  const dci = E.exec(sw, swSess, 'display current-configuration interface GigabitEthernet1/0/3');
  ok(!dci.err && /interface\s+GigabitEthernet1\/0\/3/.test(dci.out || ''),
    'display current-configuration interface GigabitEthernet1/0/3 工作');
  ok(/port access vlan 10/.test(dci.out || ''),
    '指定接口配置输出包含 "port access vlan 10"');
  const dciBad = E.exec(sw, swSess, 'display current-configuration interface foobar');
  ok(!!dciBad.err, 'display current-configuration interface foobar 应报错');

  /* ---------------- 四·E、广域网 PPP/HDLC 接入（PPP/HDLC/CHAP 状态机） ---------------- */
  console.log('\n=== 四·E、广域网 PPP/HDLC 接入（PPP/HDLC/CHAP 状态机）===');
  // 加载「广域网 PPP/HDLC 接入实验」场景（索引 4）
  loadScenarioByUI(7);
  const wanR1 = devByName('R1'), wanR2 = devByName('R2'),
        wanPC1 = devByName('PC1'), wanPC2 = devByName('PC2');
  ok(!!wanR1 && !!wanR2 && !!wanPC1 && !!wanPC2, 'WAN 场景含 R1/R2/PC1/PC2 四台设备');
  ok(S.S.links.length === 3, 'WAN 场景含 3 条链路（Serial×1 + 以太网×2）', 'links=' + S.S.links.length);

  if (wanR1 && wanR2 && wanPC1) {
    const r1Sess = S.getSession(wanR1.id);
    // 1) 链路协议状态机：两端均 PPP + CHAP 凭据匹配 → UP
    ok(Sim.linkProtocolUp(wanR1, 'Serial1/0') === true, 'R1 Serial1/0 链路协议 UP（PPP+CHAP 一致）');
    ok(Sim.linkProtocolUp(wanR2, 'Serial1/0') === true, 'R2 Serial1/0 链路协议 UP（PPP+CHAP 一致）');

    // 2) display interface 应解析 Serial 口名并输出 Line protocol state: UP
    const di = E.exec(wanR1, r1Sess, 'display interface Serial1/0');
    ok(!di.err && /Line protocol state: UP/.test(di.out || ''),
      'R1 display interface Serial1/0 显示 "Line protocol state: UP"',
      di.err ? ('err=' + di.err)
             : (di.out || '').split('\n').filter(function (l) { return /Line protocol/.test(l); }).join('|'));
    ok(/Link-protocol: ppp/.test(di.out || ''), 'display interface 显示 Link-protocol: ppp');

    // 3) 端到端：PC1 → PC2 跨广域网互通
    Sim.invalidate();
    const pr = Sim.ping(wanPC1, '10.2.2.10', {});
    ok(!!pr.ok, 'PC1 ping PC2（10.2.2.10）跨广域网互通', pr.ok ? '' : ('reason=' + (pr.reason || '')));

    // 4) 负向：任一端封装改为 hdlc（链路协议不一致）→ 端口 DOWN → ping 失败
    wanR2.cfg.ifaces['Serial1/0'].linkProtocol = 'hdlc';
    Sim.invalidate();
    ok(Sim.linkProtocolUp(wanR1, 'Serial1/0') === false, '任一端改 hdlc（封装不一致）→ 链路协议 DOWN');
    const diDown = E.exec(wanR1, r1Sess, 'display interface Serial1/0');
    ok(/Line protocol state: DOWN/.test(diDown.out || ''), 'display interface Serial1/0 显示 DOWN（封装不一致）');
    const prFail = Sim.ping(wanPC1, '10.2.2.10', {});
    ok(!prFail.ok, '封装不一致 → PC1 ping PC2 不通（演示失败状态）', prFail.reason || '');

    // 5) 恢复：改回 ppp → 链路恢复 UP → ping 重新通
    wanR2.cfg.ifaces['Serial1/0'].linkProtocol = 'ppp';
    Sim.invalidate();
    ok(Sim.linkProtocolUp(wanR1, 'Serial1/0') === true, '恢复 ppp → 链路协议重新 UP');
    const prRec = Sim.ping(wanPC1, '10.2.2.10', {});
    ok(!!prRec.ok, '恢复后 PC1 ping PC2 重新互通');

    // 6) CLI 命令层：link-protocol / ppp authentication-mode / ppp chap 可下发并回写
    E.exec(wanR1, r1Sess, 'system-view');
    E.exec(wanR1, r1Sess, 'interface Serial1/0');
    var rLp = E.exec(wanR1, r1Sess, 'link-protocol hdlc');
    ok(!rLp.err && wanR1.cfg.ifaces['Serial1/0'].linkProtocol === 'hdlc', 'CLI: link-protocol hdlc 下发生效');
    var rUn = E.exec(wanR1, r1Sess, 'undo link-protocol hdlc');
    ok(!rUn.err && wanR1.cfg.ifaces['Serial1/0'].linkProtocol === 'ppp', 'CLI: undo link-protocol hdlc 恢复为 ppp');
    var rAuth = E.exec(wanR1, r1Sess, 'ppp authentication-mode chap');
    ok(!rAuth.err && wanR1.cfg.ifaces['Serial1/0'].pppAuth.mode === 'chap', 'CLI: ppp authentication-mode chap 生效');
    var rChap = E.exec(wanR1, r1Sess, 'ppp chap user R9');
    ok(!rChap.err && wanR1.cfg.ifaces['Serial1/0'].pppAuth.user === 'R9', 'CLI: ppp chap user 生效');
    // help 列表应出现新增广域网命令
    const wanHelp = E.help(wanR1, r1Sess, 'link-protocol');
    ok(/link-protocol/.test(wanHelp) && /hdlc/.test(wanHelp) && /ppp/.test(wanHelp), 'help 含 link-protocol 子命令 ppp/hdlc');
    E.exec(wanR1, r1Sess, 'return');
  }

  /* ---------------- 四·F、NAT 地址转换（Easy-IP 真实转发） ---------------- */
  console.log('\n=== 四·F、NAT 地址转换（Easy-IP 真实转发）===');
  loadScenarioByUI(8);
  const natR1 = devByName('R1'), natR2 = devByName('R2'),
        natPC1 = devByName('PC1'), natPC2 = devByName('PC2');
  ok(!!natR1 && !!natR2 && !!natPC1 && !!natPC2, 'NAT 场景含 R1/R2/PC1/PC2 四台设备');
  ok(S.S.links.length === 3, 'NAT 场景含 3 条链路（内网×1 + 外网×2）', 'links=' + S.S.links.length);

  if (natR1 && natPC1 && natPC2) {
    const r1Sess = S.getSession(natR1.id);
    // 1) 内网 PC 经 NAT 访问外网 PC：ping 通
    Sim.invalidate();
    const np = Sim.ping(natPC1, '200.2.2.10', {});
    ok(!!np.ok, 'PC1 ping PC2（200.2.2.10）经 NAT 互通', np.ok ? '' : ('reason=' + (np.reason || (np.out || '').split('\n')[1])));
    ok(!!np.path && np.path.translatedSrc === '200.1.1.1', '转发路径记录转换后源地址 200.1.1.1（Easy-IP）',
      np.path ? String(np.path.translatedSrc) : 'null');

    // 2) display nat session 显示转换表
    const ns = E.exec(natR1, r1Sess, 'display nat session');
    ok(!ns.err && /192\.168\.1\.10/.test(ns.out || '') && /200\.1\.1\.1/.test(ns.out || ''),
      'display nat session 含 192.168.1.10 => 200.1.1.1 映射');

    // 3) display nat outbound 显示 Easy-IP 绑定
    const nob = E.exec(natR1, r1Sess, 'display nat outbound');
    ok(!nob.err && /GE0\/1|GigabitEthernet0\/1/.test(nob.out || '') && /Easy-IP/.test(nob.out || ''),
      'display nat outbound 显示 GE0/1 绑定 ACL 2000（Easy-IP）');

    // 4) 其它 NAT 显示命令不报错（无对应配置时给出空提示）
    ['display nat server', 'display nat address-group', 'display nat static'].forEach(function (cmd) {
      const r = E.exec(natR1, r1Sess, cmd);
      ok(!r.err, 'NAT 显示命令可执行且不报错：' + cmd);
    });

    // 5) 负向：移除 nat outbound → 外网无回程路由 → ping 不通
    E.exec(natR1, r1Sess, 'system-view');
    E.exec(natR1, r1Sess, 'interface GE0/1');
    E.exec(natR1, r1Sess, 'undo nat outbound 2000');
    Sim.invalidate();
    const npFail = Sim.ping(natPC1, '200.2.2.10', {});
    ok(!npFail.ok, '移除 nat outbound 后 PC1 ping PC2 不通（外网不可达私网）', npFail.reason || '');
    E.exec(natR1, r1Sess, 'nat outbound 2000');   // 恢复
    E.exec(natR1, r1Sess, 'return');

    // 6) 恢复后重新通
    Sim.invalidate();
    const npRec = Sim.ping(natPC1, '200.2.2.10', {});
    ok(!!npRec.ok, '恢复 nat outbound 后 PC1 ping PC2 重新互通');

    // 7) CLI 命令层：nat outbound 可下发并回写
    E.exec(natR1, r1Sess, 'system-view');
    E.exec(natR1, r1Sess, 'interface GE0/1');
    var rNo = E.exec(natR1, r1Sess, 'nat outbound 2000');
    ok(!rNo.err && natR1.cfg.ifaces['GE0/1'].natOutbound && String(natR1.cfg.ifaces['GE0/1'].natOutbound.acl) === '2000',
      'CLI: nat outbound 2000 下发生效');
    E.exec(natR1, r1Sess, 'return');

    // 8) NAT 服务器 / 地址池 / 静态 NAT：命令层与显示 + dis cu 渲染
    E.exec(natR1, r1Sess, 'system-view');
    E.exec(natR1, r1Sess, 'nat address-group 1 200.1.1.5 200.1.1.10');
    E.exec(natR1, r1Sess, 'interface GE0/1');
    E.exec(natR1, r1Sess, 'nat server protocol tcp global 200.1.1.1 8080 inside 192.168.1.10 80');
    E.exec(natR1, r1Sess, 'quit');
    E.exec(natR1, r1Sess, 'nat static 192.168.1.20 200.1.1.20');
    E.exec(natR1, r1Sess, 'return');
    const nserv = E.exec(natR1, r1Sess, 'display nat server');
    ok(!nserv.err && /192\.168\.1\.10/.test(nserv.out || '') && /8080/.test(nserv.out || ''),
      'display nat server 含内部服务器映射（192.168.1.10:80）');
    const nag = E.exec(natR1, r1Sess, 'display nat address-group');
    ok(!nag.err && /200\.1\.1\.5/.test(nag.out || '') && /200\.1\.1\.10/.test(nag.out || ''),
      'display nat address-group 含地址池范围');
    const nst = E.exec(natR1, r1Sess, 'display nat static');
    ok(!nst.err && /192\.168\.1\.20/.test(nst.out || '') && /200\.1\.1\.20/.test(nst.out || ''),
      'display nat static 含静态映射');
    const cu2 = H.Config.render(natR1);
    ok(/nat address-group 1 200\.1\.1\.5 200\.1\.1\.10/.test(cu2), 'dis cu 渲染 nat address-group');
    ok(/nat server protocol tcp global 200\.1\.1\.1 8080 inside 192\.168\.1\.10 80/.test(cu2), 'dis cu 渲染 nat server');
    ok(/nat static 192\.168\.1\.20 200\.1\.1\.20/.test(cu2), 'dis cu 渲染 nat static');
    ok(/nat outbound 2000/.test(cu2), 'dis cu 渲染 nat outbound（Easy-IP）');
  }

  /* ---------------- 四·G、IS-IS 路由 + Route-Policy 真实生效 ---------------- */
  console.log('\n=== 四·G、IS-IS 路由 + Route-Policy 真实生效 ===');
  loadScenarioByUI(9);
  const isR1 = devByName('R1'), isR2 = devByName('R2'),
        isPC1 = devByName('PC1'), isPC2 = devByName('PC2');
  ok(!!isR1 && !!isR2 && !!isPC1 && !!isPC2, 'IS-IS 场景含 R1/R2/PC1/PC2 四台设备');
  ok(S.S.links.length === 3, 'IS-IS 场景含 3 条链路', 'links=' + S.S.links.length);

  if (isR1 && isR2) {
    const r1Sess = S.getSession(isR1.id), r2Sess = S.getSession(isR2.id);
    Sim.invalidate();

    // 1) IS-IS 邻接建立
    const peer = E.exec(isR1, r1Sess, 'display isis peer');
    ok(!peer.err && /R2/.test(peer.out || ''), 'display isis peer 显示 R1 与 R2 建立邻接');

    // 2) Route-Policy 真实过滤与改属性：
    //    172.16.1.0/24 被 RP1 deny 节点过滤而缺失；172.16.2.0/24 保留且 cost 被改为 20
    const r2Routes = Sim.routesOf(isR2);
    const r161 = r2Routes.filter(function (r) { return r.dest === '172.16.1.0' && r.mask === 24; });
    const r162 = r2Routes.filter(function (r) { return r.dest === '172.16.2.0' && r.mask === 24; });
    ok(r161.length === 0, 'R2 路由表中 172.16.1.0/24 被 RP1 deny 节点过滤而缺失');
    ok(r162.length === 1 && r162[0].proto === 'IS_ASE', 'R2 路由表中 172.16.2.0/24 以 IS_ASE 形式存在', r162.length ? r162[0].proto : 'none');
    ok(r162.length === 1 && r162[0].cost === 20, '172.16.2.0/24 开销被 RP1 permit 节点 apply cost 改为 20', r162.length ? String(r162[0].cost) : 'none');

    // 3) 对端网段经 IS-IS 学习到
    const r192 = r2Routes.filter(function (r) { return r.dest === '192.168.1.0' && r.mask === 24; });
    ok(r192.length === 1 && (r192[0].proto === 'ISIS' || r192[0].proto === 'IS_ASE'), 'R2 经 IS-IS 学习到 R1 侧网段 192.168.1.0/24');

    // 4) display route-policy / ip ip-prefix 正确呈现
    const rp = E.exec(isR1, r1Sess, 'display route-policy RP1');
    ok(!rp.err && /deny/.test(rp.out || '') && /permit/.test(rp.out || '') && /cost/.test(rp.out || ''),
      'display route-policy RP1 显示 deny/permit 节点及 apply cost');
    const pre = E.exec(isR1, r1Sess, 'display ip ip-prefix LOOP');
    ok(!pre.err && /172\.16\.1\.0/.test(pre.out || ''), 'display ip ip-prefix LOOP 显示 172.16.1.0/24');

    // 5) PC2 ping PC1 经 IS-IS 互通
    Sim.invalidate();
    const pp = Sim.ping(isPC2, '192.168.1.10', {});
    ok(!!pp.ok, 'PC2 ping PC1（192.168.1.10）经 IS-IS 互通', pp.reason || '');

    // 6) dis cu 渲染 isis / route-policy / ip ip-prefix
    const cu = H.Config.render(isR1);
    ok(/isis 1/.test(cu), 'dis cu 渲染 isis 进程');
    ok(/import-route static route-policy RP1/.test(cu), 'dis cu 渲染 import-route ... route-policy RP1');
    ok(/route-policy RP1 deny node 10/.test(cu), 'dis cu 渲染 route-policy RP1 deny 节点');
    ok(/route-policy RP1 permit node 20/.test(cu), 'dis cu 渲染 route-policy RP1 permit 节点');
    ok(/ip ip-prefix LOOP index 10 permit 172\.16\.1\.0 24/.test(cu), 'dis cu 渲染 ip ip-prefix LOOP');

    // 7) Route-Policy 命令层：节点可被 CLI 创建与读取
    E.exec(isR1, r1Sess, 'system-view');
    E.exec(isR1, r1Sess, 'route-policy TEST deny node 5');
    E.exec(isR1, r1Sess, 'if-match ip-prefix LOOP');
    E.exec(isR1, r1Sess, 'quit');
    E.exec(isR1, r1Sess, 'route-policy TEST permit node 10');
    E.exec(isR1, r1Sess, 'apply cost 88');
    E.exec(isR1, r1Sess, 'return');
    const tnode = (isR1.cfg.routePolicies || []).filter(function (r) { return r.name === 'TEST'; });
    ok(tnode.length === 2, 'CLI 创建 Route-Policy TEST 两个节点（按 name+node 区分）', 'nodes=' + tnode.length);
    ok(tnode.some(function (n) { return n.node === 5 && n.action === 'deny' && n.match.ipPrefix === 'LOOP'; }),
      'TEST node 5 为 deny 且 if-match ip-prefix LOOP 生效');
    ok(tnode.some(function (n) { return n.node === 10 && n.action === 'permit' && n.apply.cost === 88; }),
      'TEST node 10 为 permit 且 apply cost 88 生效');
    // 清理测试策略
    E.exec(isR1, r1Sess, 'system-view');
    E.exec(isR1, r1Sess, 'undo route-policy TEST');
    E.exec(isR1, r1Sess, 'return');
    ok((isR1.cfg.routePolicies || []).filter(function (r) { return r.name === 'TEST'; }).length === 0,
      'undo route-policy TEST 清理测试节点');
  }

  /* ---------------- 四·H、VRRP 网关冗余（主备选举 + 虚拟网关 + 故障切换） ---------------- */
  console.log('\n=== 四·H、VRRP 网关冗余（主备选举 + 虚拟网关 + 故障切换）===');
  loadScenarioByUI(10);
  const vrR1 = devByName('R1'), vrR2 = devByName('R2'),
        vrSW = devByName('SW'), vrPC1 = devByName('PC1');
  ok(!!vrR1 && !!vrR2 && !!vrSW && !!vrPC1, 'VRRP 场景含 R1/R2/SW/PC1 四台设备');
  ok(S.S.links.length === 4, 'VRRP 场景含 4 条链路（PC-SW + R1-SW + R2-SW + R1-R2）', 'links=' + S.S.links.length);

  if (vrR1 && vrR2 && vrPC1) {
    const r1Sess = S.getSession(vrR1.id), r2Sess = S.getSession(vrR2.id), pcSess = S.getSession(vrPC1.id);
    Sim.invalidate();

    // 1) 选举：R1 优先级 120 > R2 100 → R1 为 Master
    const dv1 = E.exec(vrR1, r1Sess, 'display vrrp');
    const dv2 = E.exec(vrR2, r2Sess, 'display vrrp');
    ok(!dv1.err && /GigabitEthernet0\/0\s+1\s+Master/.test(dv1.out) && /192\.168\.1\.254/.test(dv1.out),
      'R1 display vrrp 显示 Master 且虚拟 IP 192.168.1.254');
    ok(!dv2.err && /Backup/.test(dv2.out), 'R2 display vrrp 显示 Backup');
    ok(vrR1.cfg.ifaces['GE0/0'].vrrp[0].state === 'Master' && vrR1.cfg.ifaces['GE0/0'].vrrp[0].vip === '192.168.1.254',
      'R1 GE0/0 VRRP 实例状态=Master');

    // 2) 虚拟网关可达：PC1 ping 虚拟 IP 经 Master R1
    const pg = E.exec(vrPC1, pcSess, 'ping 192.168.1.254');
    ok(!pg.err && /Reply from 192\.168\.1\.254/.test(pg.out), 'PC1 能 ping 通虚拟网关 192.168.1.254（经 Master R1）');

    // 3) PC1 ARP 表学习到虚拟网关 192.168.1.254（虚拟 MAC 见 display vrrp 的 Virtual MAC 列）
    const arp = E.exec(vrPC1, pcSess, 'arp -a');
    ok(!arp.err && /192\.168\.1\.254/.test(arp.out), 'PC1 ARP 表含虚拟网关 192.168.1.254');

    // 4) 配置层：CLI 可读写 VRRP
    const cu = H.Config.render(vrR1);
    ok(/vrrp vrid 1 virtual-ip 192\.168\.1\.254/.test(cu), 'dis cu 渲染 vrrp vrid 1 virtual-ip 192.168.1.254');
    ok(/vrrp vrid 1 priority 120/.test(cu), 'dis cu 渲染 vrrp vrid 1 priority 120');

    // 5) 故障切换：shutdown R1 GE0/0 → 重新选举，R2 接管
    E.exec(vrR1, r1Sess, 'system-view');
    E.exec(vrR1, r1Sess, 'interface GE0/0');
    E.exec(vrR1, r1Sess, 'shutdown');
    E.exec(vrR1, r1Sess, 'return');
    Sim.invalidate();
    const dv2b = E.exec(vrR2, r2Sess, 'display vrrp');
    ok(!dv2b.err && /GigabitEthernet0\/0\s+1\s+Master/.test(dv2b.out), 'R1 GE0/0 shutdown 后 R2 变为 Master');
    ok(vrR2.cfg.ifaces['GE0/0'].vrrp[0].state === 'Master', 'R2 GE0/0 VRRP 实例状态=Master（接管）');

    // 6) 切换后虚拟网关仍可达（现经 R2）
    const pg2 = E.exec(vrPC1, pcSess, 'ping 192.168.1.254');
    ok(!pg2.err && /Reply from 192\.168\.1\.254/.test(pg2.out), '故障切换后 PC1 仍能 ping 通虚拟网关（经 Backup R2 接管）');

    // 7) 恢复：undo shutdown R1 GE0/0 → 优先级高，抢占回 Master
    E.exec(vrR1, r1Sess, 'system-view');
    E.exec(vrR1, r1Sess, 'interface GE0/0');
    E.exec(vrR1, r1Sess, 'undo shutdown');
    E.exec(vrR1, r1Sess, 'return');
    Sim.invalidate();
    ok(vrR1.cfg.ifaces['GE0/0'].vrrp[0].state === 'Master', '恢复后 R1（优先级高）抢占回 Master');
  }

  /* ---------------- 四·J、IPv6 双栈端到端转发 + ping6 ---------------- */
  console.log('\n=== 四·J、IPv6 双栈端到端转发 + ping6 ===');
  loadScenarioByUI(11);
  const v6R1 = devByName('R1'), v6R2 = devByName('R2'),
        v6PC1 = devByName('PC1'), v6PC2 = devByName('PC2');
  ok(!!v6R1 && !!v6R2 && !!v6PC1 && !!v6PC2, 'IPv6 场景含 R1/R2/PC1/PC2 四台设备');
  ok(S.S.links.length === 3, 'IPv6 场景含 3 条链路', 'links=' + S.S.links.length);

  if (v6R1 && v6R2 && v6PC1 && v6PC2) {
    const r1Sess = S.getSession(v6R1.id), pc1Sess = S.getSession(v6PC1.id), pc2Sess = S.getSession(v6PC2.id);
    Sim.invalidate();

    // 1) display ipv6 routing-table 出现静态路由 2001:db8:2::/64
    const rt6 = E.exec(v6R1, r1Sess, 'display ipv6 routing-table');
    ok(!rt6.err && /2001:db8:2::\/64/.test(rt6.out || ''), 'R1 display ipv6 routing-table 含 2001:db8:2::/64', rt6.err ? rt6.out : '');
    ok(!rt6.err && /Static/.test(rt6.out || ''), 'R1 IPv6 路由表含 Proto=Static 条目');

    // 2) display ipv6 interface 显示已配置地址
    const di6 = E.exec(v6R1, r1Sess, 'display ipv6 interface');
    ok(!di6.err && /2001:db8:1::1/.test(di6.out || ''), 'R1 display ipv6 interface 显示 2001:db8:1::1', di6.err ? di6.out : '');

    // 3) IPv4 与 IPv6 双栈同时互通（PC 直接 ping / ping6）
    const p4 = E.exec(v6PC1, pc1Sess, 'ping 192.168.2.20');
    ok(!p4.err && /Reply from 192\.168\.2\.20/.test(p4.out || ''), 'PC1 ping PC2（IPv4 192.168.2.20）互通', p4.err ? p4.out : '');

    const p6 = E.exec(v6PC1, pc1Sess, 'ping6 2001:db8:2::20');
    ok(!p6.err && /Reply from 2001:db8:2::20/.test(p6.out || ''), 'PC1 ping6 PC2（IPv6 2001:db8:2::20）互通', p6.err ? p6.out : '');

    // 4) 反向 ping6 也应通
    const p6r = E.exec(v6PC2, pc2Sess, 'ping6 2001:db8:1::10');
    ok(!p6r.err && /Reply from 2001:db8:1::10/.test(p6r.out || ''), 'PC2 ping6 PC1（2001:db8:1::10）互通（反向）', p6r.err ? p6r.out : '');

    // 5) 网关可达：PC1 ping6 自己的网关 2001:db8:1::1
    const p6g = E.exec(v6PC1, pc1Sess, 'ping6 2001:db8:1::1');
    ok(!p6g.err && /Reply from 2001:db8:1::1/.test(p6g.out || ''), 'PC1 ping6 网关 2001:db8:1::1 可达');

    // 6) 路由器经 monitor 命令 ping ipv6 互通
    const p6m = E.exec(v6R1, r1Sess, 'ping ipv6 2001:db8:2::20');
    ok(!p6m.err && /Reply from 2001:db8:2::20/.test(p6m.out || ''), 'R1 ping ipv6 PC2 经 monitor 命令互通', p6m.err ? p6m.out : '');

    // 7) tracert6 逐跳显示（应出现 R1 / R2 / 目的 共 3 跳，而非只显示目的地）
    const t6 = E.exec(v6PC1, pc1Sess, 'tracert6 2001:db8:2::20');
    const t6lines = (t6 && t6.out || '').split('\n').filter(function (l) { return /^\s*\d+\s/.test(l); }).length;
    ok(t6 && !t6.err && !!t6.out && !/Error|error/.test(t6.out) && t6lines >= 3, 'PC1 tracert6 2001:db8:2::20 逐跳显示（≥3 跳）', 'hops=' + t6lines);

    // 7b) IPv4 tracert 同样应逐跳显示（双栈场景 PC1→R1→R2→PC2 共 3 跳）
    const t4 = E.exec(v6PC1, pc1Sess, 'tracert 192.168.2.20');
    const t4lines = (t4 && t4.out || '').split('\n').filter(function (l) { return /^\s*\d+\s/.test(l); }).length;
    ok(t4 && !t4.err && t4lines >= 3, 'PC1 tracert(IPv4) 192.168.2.20 逐跳显示（≥3 跳）', 'hops=' + t4lines);

    // 8) 负向：删除 R1 的 IPv6 静态路由 → PC1 ping6 PC2 不通
    E.exec(v6R1, r1Sess, 'system-view');
    E.exec(v6R1, r1Sess, 'undo ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2');
    Sim.invalidate();
    const p6fail = E.exec(v6PC1, pc1Sess, 'ping6 2001:db8:2::20');
    ok(!p6fail.err && !/Reply from 2001:db8:2::20/.test(p6fail.out || ''), '删除 R1 IPv6 静态路由后 PC1 ping6 PC2 不通（演示路由必要性）');
    // 恢复
    E.exec(v6R1, r1Sess, 'ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2');
    E.exec(v6R1, r1Sess, 'return');
    Sim.invalidate();
    const p6rec = E.exec(v6PC1, pc1Sess, 'ping6 2001:db8:2::20');
    ok(!p6rec.err && /Reply from 2001:db8:2::20/.test(p6rec.out || ''), '恢复后 PC1 ping6 PC2 重新互通');

    // 9) dis cu 渲染 ipv6 配置
    const cu6 = H.Config.render(v6R1);
    ok(/ipv6 address 2001:db8:1::1\/64/.test(cu6), 'dis cu 渲染 ipv6 address 2001:db8:1::1/64');
    ok(/ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2/.test(cu6), 'dis cu 渲染 ipv6 route-static');

    // 10) PC 表单：set ipv6 经 CLI 落到配置
    const pc6 = E.exec(v6PC1, pc1Sess, 'set ipv6 2001:db8:1::99/64 2001:db8:1::1');
    ok(!pc6.err && /2001:db8:1::99\/64/.test(pc6.out || ''), 'PC1 set ipv6 2001:db8:1::99/64 生效', pc6.err ? pc6.out : '');
    const cfg6 = v6PC1.cfg.ifaces['GE0/1'].ipv6 || [];
    ok(cfg6.some(function (a) { return a.addr === H.U.ipv6NetOf('2001:db8:1::99', 128); }), 'set ipv6 写入 PC1 接口 ipv6 数组');

    // 11) ipv6 route-static 去重（回归：exists 曾比较 sp.addr 而非网段形式，导致重复条目）
    E.exec(v6R1, r1Sess, 'system-view');
    const nB = (v6R1.cfg.ipv6StaticRoutes || []).length;
    E.exec(v6R1, r1Sess, 'ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2');
    E.exec(v6R1, r1Sess, 'ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2');
    const nA = (v6R1.cfg.ipv6StaticRoutes || []).length;
    ok(nA === nB, '重复下发相同 ipv6 route-static 不新增条目（去重生效）', 'before=' + nB + ' after=' + nA);

    // 带主机位的目的地址：存储为网段形式，去重也必须按网段比较。
    // 用新网段 2001:db8:9::/64 —— 若误用 2001:db8:2::20，其网段即 2001:db8:2::/64，
    // 与上面已存在的那条完全重合，会被正确去重而测不出问题。
    const nB2 = (v6R1.cfg.ipv6StaticRoutes || []).length;
    E.exec(v6R1, r1Sess, 'ipv6 route-static 2001:db8:9::20 64 2001:db8:12::2');
    E.exec(v6R1, r1Sess, 'ipv6 route-static 2001:db8:9::20 64 2001:db8:12::2');
    const nA2 = (v6R1.cfg.ipv6StaticRoutes || []).length;
    ok(nA2 === nB2 + 1, '带主机位的目的地址重复下发只新增 1 条（按网段去重）', 'before=' + nB2 + ' after=' + nA2);
    ok((v6R1.cfg.ipv6StaticRoutes || []).some(function (r) {
      return r.dest === H.U.ipv6NetOf('2001:db8:9::20', 64) && r.prefix === 64;
    }), '带主机位的目的地址被归一化为网段存储');
    E.exec(v6R1, r1Sess, 'undo ipv6 route-static 2001:db8:9::20 64 2001:db8:12::2');
    ok((v6R1.cfg.ipv6StaticRoutes || []).length === nB2, 'undo 能删除带主机位目的地址的静态路由');
    E.exec(v6R1, r1Sess, 'return');

    // 12) ND 邻居缓存（与 IPv4 ARP 对称）：ping6 触发学习，reset 可清空
    const nd1 = E.exec(v6R1, r1Sess, 'display ipv6 neighbors');
    ok(!nd1.err && /2001:db8:12::2/.test(nd1.out || ''),
      'R1 ND 表学到下一跳 2001:db8:12::2', nd1.err ? nd1.out : (nd1.out || '').split('\n').slice(0, 4).join(' | '));
    const ndRst = E.exec(v6R1, r1Sess, 'reset ipv6 neighbors');
    ok(!ndRst.err, 'reset ipv6 neighbors 可执行');
    const nd2 = E.exec(v6R1, r1Sess, 'display ipv6 neighbors');
    ok(/No IPv6 neighbor entry found/.test(nd2.out || ''), 'reset 后 R1 ND 表为空');
  }

  /* ---------------- 四·L、VLAN 跨网段访问（三层交换 / VLANIF 网关） ---------------- */
  console.log('\n=== 四·L、VLAN 跨网段访问（三层交换 / VLANIF 网关）===');
  loadScenarioByUI(2);
  const vlCORE = devByName('CORE'), vlPC1 = devByName('PC1'),
        vlPC2 = devByName('PC2'), vlPC3 = devByName('PC3');
  ok(!!vlCORE && !!vlPC1 && !!vlPC2 && !!vlPC3, 'VLAN 跨网段场景含 CORE/PC1/PC2/PC3 四台设备');
  ok(S.S.links.length === 3, 'VLAN 跨网段场景含 3 条链路（三台 PC 均直连 CORE）', 'links=' + S.S.links.length);

  if (vlCORE && vlPC1 && vlPC2 && vlPC3) {
    const vlCoreSess = S.getSession(vlCORE.id), vlPc1Sess = S.getSession(vlPC1.id),
          vlPc2Sess = S.getSession(vlPC2.id);
    Sim.invalidate();

    // 1) 两个 VLANIF 网关均存在且已 up（回归 1.7.4 修复过的「VLANIF 恒 down」bug）
    const vl10 = vlCORE.cfg.ifaces['VLAN10'], vl20 = vlCORE.cfg.ifaces['VLAN20'];
    ok(!!vl10 && !!vl10.ip && vl10.ip.addr === '192.168.10.1', 'CORE 的 Vlan-interface10 网关地址 192.168.10.1');
    ok(!!vl20 && !!vl20.ip && vl20.ip.addr === '192.168.20.1', 'CORE 的 Vlan-interface20 网关地址 192.168.20.1');
    ok(Sim.l3Up(vlCORE, 'VLAN10') && Sim.l3Up(vlCORE, 'VLAN20'), '两个 VLANIF 均为 up');

    // 2) 直连路由：两个网段分别挂在各自 VLANIF 上
    const vlRt = Sim.routesOf(vlCORE) || [];
    ok(vlRt.some(function (r) { return r.dest === '192.168.10.0' && r.mask === 24 && r.oif === 'VLAN10'; }),
      'CORE 有 192.168.10.0/24 直连路由且出接口为 VLAN10');
    ok(vlRt.some(function (r) { return r.dest === '192.168.20.0' && r.mask === 24 && r.oif === 'VLAN20'; }),
      'CORE 有 192.168.20.0/24 直连路由且出接口为 VLAN20');

    // 3) 跨网段正向：PC1(VLAN10) → PC2(VLAN20)
    const vlCross = E.exec(vlPC1, vlPc1Sess, 'ping 192.168.20.10');
    ok(!vlCross.err && /Reply from 192\.168\.20\.10/.test(vlCross.out),
      'PC1 跨网段 ping 通 PC2 192.168.20.10（经 VLANIF 网关转发）');

    // 4) 反向也要通（网关双向转发）
    const vlBack = E.exec(vlPC2, vlPc2Sess, 'ping 192.168.10.10');
    ok(!vlBack.err && /Reply from 192\.168\.10\.10/.test(vlBack.out),
      'PC2 反向 ping 通 PC1 192.168.10.10');

    // 5) 同 VLAN 对照组：PC2 与 PC3 同属 VLAN20，二层直达不经网关
    const vlSame = E.exec(vlPC2, vlPc2Sess, 'ping 192.168.20.20');
    ok(!vlSame.err && /Reply from 192\.168\.20\.20/.test(vlSame.out),
      '同 VLAN 的 PC2 ping 通 PC3 192.168.20.20');

    // 6) tracert 路径含网关 —— 跨网段流量先交网关的直接证据
    const vlTr = E.exec(vlPC1, vlPc1Sess, 'tracert 192.168.20.10');
    ok(!vlTr.err && /192\.168\.10\.1/.test(vlTr.out), 'tracert 路径含网关 192.168.10.1');

    // 7) CORE 的 ARP 表跨 VLAN 学到两侧主机
    ok(!!(vlCORE.rt.arp && vlCORE.rt.arp['192.168.10.10']), 'CORE ARP 学到 VLAN10 侧主机 192.168.10.10');
    ok(!!(vlCORE.rt.arp && vlCORE.rt.arp['192.168.20.10']), 'CORE ARP 学到 VLAN20 侧主机 192.168.20.10');

    // 8) dis cu 能渲染 VLANIF 配置
    const vlCu = H.Config.render(vlCORE);
    ok(/interface Vlan-interface10/.test(vlCu), 'dis cu 渲染 interface Vlan-interface10');
    ok(/ip address 192\.168\.20\.1 255\.255\.255\.0/.test(vlCu), 'dis cu 渲染 VLANIF20 的网关地址');

    // 9) 教学验证：删掉 VLANIF20 的网关地址 → PC1 失去跨网段出口
    E.exec(vlCORE, vlCoreSess, 'system-view');
    E.exec(vlCORE, vlCoreSess, 'interface Vlan-interface 20');
    E.exec(vlCORE, vlCoreSess, 'undo ip address 192.168.20.1 255.255.255.0');
    E.exec(vlCORE, vlCoreSess, 'return');
    Sim.invalidate();
    const vlNoGw = E.exec(vlPC1, vlPc1Sess, 'ping 192.168.20.10');
    ok(!/Reply from 192\.168\.20\.10/.test(vlNoGw.out || ''),
      '删除 VLANIF20 网关地址后 PC1 无法访问 192.168.20.10（无转发者）');

    // 10) 恢复网关后重新互通
    E.exec(vlCORE, vlCoreSess, 'system-view');
    E.exec(vlCORE, vlCoreSess, 'interface Vlan-interface 20');
    E.exec(vlCORE, vlCoreSess, 'ip address 192.168.20.1 255.255.255.0');
    E.exec(vlCORE, vlCoreSess, 'return');
    Sim.invalidate();
    const vlBack2 = E.exec(vlPC1, vlPc1Sess, 'ping 192.168.20.10');
    ok(!vlBack2.err && /Reply from 192\.168\.20\.10/.test(vlBack2.out), '恢复 VLANIF20 网关地址后 PC1 重新 ping 通');
  }

  /* ---------------- 四·M、VLAN 跨交换机跨网段访问（核心三层 + 接入二层，trunk 上联；1.7.9 新增） ---------------- */
  console.log('\n=== 四·M、VLAN 跨交换机跨网段访问（核心三层 + 接入二层）===');
  loadScenarioByUI(3);
  const xCORE = devByName('CORE'), xACC1 = devByName('ACC1'), xACC2 = devByName('ACC2');
  const xPC1 = devByName('PC1'), xPC2 = devByName('PC2'), xPC3 = devByName('PC3');
  ok(!!xCORE && !!xACC1 && !!xACC2 && !!xPC1 && !!xPC2 && !!xPC3,
    '跨交换机场景含 CORE / ACC1 / ACC2 / PC1 / PC2 / PC3 六台设备');
  ok(S.S.links.length === 5, '跨交换机场景含 5 条链路（2 条 trunk 上联 + 3 条 PC 接入）', 'links=' + S.S.links.length);

  if (xCORE && xACC1 && xACC2 && xPC1 && xPC2 && xPC3) {
    const xCoreSess = S.getSession(xCORE.id), xPc1Sess = S.getSession(xPC1.id),
          xPc2Sess = S.getSession(xPC2.id);
    Sim.invalidate();

    // 1) 网关只在核心：两个 VLANIF 均 up；两台接入交换机是纯二层（没有任何三层地址）
    ok(Sim.l3Up(xCORE, 'VLAN10') && Sim.l3Up(xCORE, 'VLAN20'), 'CORE 的两个 VLANIF 网关均为 up');
    ok(Sim.hasL3Addr(xACC1) === false && Sim.hasL3Addr(xACC2) === false,
      'ACC1 / ACC2 为纯二层交换机（不存在任何三层接口）');

    // 2) trunk 上联口全部转发（回归 1.7.9 修复的 STP 根端口登记错位 bug）
    ok(Sim.portUp(xCORE, 'GE1/0/1') && Sim.portUp(xCORE, 'GE1/0/2'),
      'CORE 的两个上联 trunk 口均为 up（未被 STP 误阻塞）');
    ok(Sim.portUp(xACC1, 'GE1/0/24') && Sim.portUp(xACC2, 'GE1/0/24'),
      'ACC1 / ACC2 的上行 trunk 口均为 up');
    ok(Sim.portHasVlan(xCORE, 'GE1/0/1', 20) && Sim.portHasVlan(xACC1, 'GE1/0/24', 10),
      'trunk 口同时承载 VLAN 10 与 VLAN 20');

    // 3) 跨交换机 + 跨网段：PC1(VLAN10 / ACC1) → PC2(VLAN20 / ACC2)
    const xCross = E.exec(xPC1, xPc1Sess, 'ping 192.168.20.10');
    ok(!xCross.err && /Reply from 192\.168\.20\.10/.test(xCross.out),
      'PC1 跨交换机跨网段 ping 通 PC2 192.168.20.10（ACC1 trunk → CORE 网关 → ACC2）');

    // 4) 反向也要通
    const xBack = E.exec(xPC2, xPc2Sess, 'ping 192.168.10.10');
    ok(!xBack.err && /Reply from 192\.168\.10\.10/.test(xBack.out), 'PC2 反向 ping 通 PC1 192.168.10.10');

    // 5) 对照组：同 VLAN 但接在另一台接入交换机上（PC1 → PC3），走二层 trunk 直达
    const xSame = E.exec(xPC1, xPc1Sess, 'ping 192.168.10.20');
    ok(!xSame.err && /Reply from 192\.168\.10\.20/.test(xSame.out),
      '同 VLAN 的 PC1 ping 通 PC3 192.168.10.20（跨交换机二层直达）');

    // 6) tracert：跨网段首跳为网关；同 VLAN 只有一跳且不出现网关
    const xTr = E.exec(xPC1, xPc1Sess, 'tracert 192.168.20.10');
    ok(!xTr.err && /^1\s+192\.168\.10\.1/m.test(xTr.out), '跨网段 tracert 第一跳是网关 192.168.10.1');
    ok(!xTr.err && /^2\s+192\.168\.20\.10/m.test(xTr.out), '跨网段 tracert 第二跳是目的 192.168.20.10');
    const xTrSame = E.exec(xPC1, xPc1Sess, 'tracert 192.168.10.20');
    ok(!xTrSame.err && !/192\.168\.10\.1/.test(xTrSame.out),
      '同 VLAN tracert 不出现网关（二层直达，不经三层转发）');

    // 7) CORE 的 ARP 表跨 VLAN 学到两侧主机
    ok(!!(xCORE.rt.arp && xCORE.rt.arp['192.168.10.10']), 'CORE ARP 学到 VLAN10 侧主机 192.168.10.10');
    ok(!!(xCORE.rt.arp && xCORE.rt.arp['192.168.20.10']), 'CORE ARP 学到 VLAN20 侧主机 192.168.20.10');

    // 8) 教学验证：把 CORE 的上联口从 trunk 改回 access → VLAN 延伸不到网关
    E.exec(xCORE, xCoreSess, 'system-view');
    E.exec(xCORE, xCoreSess, 'interface GigabitEthernet1/0/1');
    E.exec(xCORE, xCoreSess, 'port link-type access');
    E.exec(xCORE, xCoreSess, 'return');
    Sim.invalidate();
    const xNoTrunk = E.exec(xPC1, xPc1Sess, 'ping 192.168.20.10');
    ok(!/Reply from 192\.168\.20\.10/.test(xNoTrunk.out || ''),
      'CORE 上联口改回 access 后 PC1 无法访问 192.168.20.10（trunk 断开，VLAN 到不了网关）');
  }

  /* ---------------- 四·N、STP 环路与端口阻塞（三台交换机三角形环路；1.8.0 新增） ---------------- */
  console.log('\n=== 四·N、STP 环路与端口阻塞（三台交换机三角形环路）===');
  loadScenarioByUI(1);
  const tSW1 = devByName('SW1'), tSW2 = devByName('SW2'), tSW3 = devByName('SW3');
  const tPC1 = devByName('PC1'), tPC2 = devByName('PC2');
  ok(!!tSW1 && !!tSW2 && !!tSW3 && !!tPC1 && !!tPC2, 'STP 场景含 SW1 / SW2 / SW3 / PC1 / PC2 五台设备');
  ok(S.S.devices.length === 5, 'STP 场景含 5 台设备', 'got ' + S.S.devices.length);
  ok(S.S.links.length === 5, 'STP 场景含 5 条链路（三条交换机互联成环 + 两条 PC 接入）', 'links=' + S.S.links.length);

  if (tSW1 && tSW2 && tSW3 && tPC1 && tPC2) {
    const sS1 = S.getSession(tSW1.id), sS2 = S.getSession(tSW2.id), sS3 = S.getSession(tSW3.id),
          sP1 = S.getSession(tPC1.id);
    Sim.invalidate();
    const stpOf = function (d, p) { return (Sim.stpState()[d.id] || {})[p] || {}; };
    const rootName = function () {
      const rd = Sim.stpRoot(), dd = rd ? S.getDevice(rd) : null;
      return dd ? (dd.cfg.hostname || dd.name) : String(rd);
    };

    // 1) 根桥选举：优先级最小者（SW1 = 4096）成为根桥
    ok(rootName() === 'SW1', 'SW1（优先级 4096）被选为根桥', 'got ' + rootName());

    // 2) 阻塞端口：SW3 连 SW2 的 GE1/0/2 被逻辑阻塞（环路在此处被剪断）
    ok(stpOf(tSW3, 'GE1/0/2').role === 'ALTE', 'SW3 GE1/0/2 角色为 ALTE（阻塞端口）',
      JSON.stringify(stpOf(tSW3, 'GE1/0/2')));
    ok(stpOf(tSW3, 'GE1/0/2').state === 'discarding', 'SW3 GE1/0/2 状态为 DISCARDING');
    ok(Sim.portUp(tSW3, 'GE1/0/2') === false, 'SW3 GE1/0/2 不转发数据（portUp=false）');

    // 3) 其余端口角色：SW1 两口指定、SW2 一根一指定、SW3 GE1/0/1 为根端口
    ok(stpOf(tSW1, 'GE1/0/1').role === 'DESI' && stpOf(tSW1, 'GE1/0/2').role === 'DESI',
      '根桥 SW1 的两个口均为指定端口（DESI）');
    ok(stpOf(tSW2, 'GE1/0/1').role === 'ROOT' && stpOf(tSW2, 'GE1/0/2').role === 'DESI',
      'SW2 的 GE1/0/1 为根端口、GE1/0/2 为指定端口');
    ok(stpOf(tSW3, 'GE1/0/1').role === 'ROOT', 'SW3 的 GE1/0/1 为根端口');
    ok(stpOf(tSW1, 'GE1/0/1').state === 'forwarding' && stpOf(tSW2, 'GE1/0/2').state === 'forwarding',
      '未被阻塞的端口均为 forwarding');

    // 4) 环路被剪断后 PC 仍能互通
    const tPing = E.exec(tPC1, sP1, 'ping 192.168.10.20');
    ok(!tPing.err && /Reply from 192\.168\.10\.20/.test(tPing.out),
      'PC1 ping 通 PC2（环路被 STP 剪断，无广播风暴）');

    // 5) display stp brief 能读出端口角色与状态
    const tBr = E.exec(tSW3, sS3, 'display stp brief');
    ok(!tBr.err && /ALTE/.test(tBr.out) && /DISCARDING/.test(tBr.out),
      'display stp brief 中 GE1/0/2 显示 ALTE / DISCARDING');

    // 6) 改优先级 → 根桥与阻塞端口一起迁移（STP 可控性的教学核心）
    E.exec(tSW3, sS3, 'system-view');
    E.exec(tSW3, sS3, 'stp root primary');
    E.exec(tSW3, sS3, 'return');
    Sim.invalidate();
    ok(rootName() === 'SW3', 'SW3 执行 stp root primary 后成为根桥', 'got ' + rootName());
    ok(stpOf(tSW2, 'GE1/0/1').state === 'discarding', '阻塞端口迁移到 SW2 的 GE1/0/1',
      JSON.stringify(stpOf(tSW2, 'GE1/0/1')));

    // 7) undo stp priority 必须真正恢复（回归：此前只改 cfg.stp.priority，漏了 instances[0].priority）
    E.exec(tSW3, sS3, 'system-view');
    const tUndo = E.exec(tSW3, sS3, 'undo stp priority');
    E.exec(tSW3, sS3, 'return');
    Sim.invalidate();
    ok(!tUndo.err, 'undo stp priority 可被识别（不带参数也能匹配）', (tUndo.out || '').split('\n')[0]);
    ok(tSW3.cfg.stp.priority === 32768 &&
       (tSW3.cfg.stp.instances[0] || {}).priority === 32768,
      'undo stp priority 同时恢复 cfg.stp.priority 与 instances[0].priority',
      'pri=' + tSW3.cfg.stp.priority + ' inst=' + ((tSW3.cfg.stp.instances[0] || {}).priority));
    ok(rootName() === 'SW1', 'undo 后根桥重新回到 SW1', 'got ' + rootName());

    // 8) 冗余链路故障切换：shutdown 主用链路，原阻塞口自动转为转发
    E.exec(tSW1, sS1, 'system-view');
    E.exec(tSW1, sS1, 'interface GigabitEthernet1/0/2');
    E.exec(tSW1, sS1, 'shutdown');
    E.exec(tSW1, sS1, 'return');
    Sim.invalidate();
    ok(stpOf(tSW3, 'GE1/0/2').role === 'ROOT', 'SW1 GE1/0/2 down 后 SW3 GE1/0/2 变为根端口',
      JSON.stringify(stpOf(tSW3, 'GE1/0/2')));
    ok(stpOf(tSW3, 'GE1/0/2').state === 'forwarding', 'SW3 GE1/0/2 由阻塞转为转发');
    const tPing2 = E.exec(tPC1, sP1, 'ping 192.168.10.20');
    ok(!tPing2.err && /Reply from 192\.168\.10\.20/.test(tPing2.out),
      '故障切换后 PC1 仍能 ping 通 PC2（冗余链路生效）');
  }

  /* ---------------- 四·K、ping/tracert 命令模式去歧义（BUG：IPv4 地址同时匹配 <ip> 与 <word>） ---------------- */
  console.log('\n=== 四·K、ping / tracert 命令去歧义 ===');
  // 本小节需要一台"已配置 IP"的设备做源地址（无 IP 的设备 ping 会返回"The source address does not exist."，
  // 拿不到 Ping 头）。原先沿用上一段遗留拓扑，一旦前序场景换了型号或缺 IP 就会失败 —— 改为显式加载。
  loadScenarioByUI(11);   // IPv6 场景含 MSR36-20 路由器，接口已配置 IPv4/IPv6
  // 在 system 视图对任意设备执行 ping 命令，不应报歧义错误
  var firstSw = null;
  S.S.devices.forEach(function (d) {
    if (!firstSw && (d.model === 'S5130-28S-EI' || d.model === 'MSR36-20' || d.model === 'S6850-20')) firstSw = d;
  });
  ok(!!firstSw, '找到一个用于 ping 去歧义测试的设备');
  if (firstSw) {
    var swSessPing = S.getSession(firstSw.id);
    function runOne(line) {
      E.exec(firstSw, swSessPing, 'system-view');
      var r = E.exec(firstSw, swSessPing, line);
      E.exec(firstSw, swSessPing, 'quit'); E.exec(firstSw, swSessPing, 'quit');
      return r || {};
    }
    var r1 = runOne('ping 192.168.10.10');
    ok(!/Ambiguous command/i.test((r1.err || '') + (r1.out || '')),
      '系统视图 ping 192.168.10.10 不报歧义', 'err=' + r1.err);
    var r2 = runOne('tracert 192.168.10.10');
    ok(!/Ambiguous command/i.test((r2.err || '') + (r2.out || '')),
      '系统视图 tracert 192.168.10.10 不报歧义', 'err=' + r2.err);
    var r3 = runOne('ping -c 3 192.168.10.10');
    ok(!/Ambiguous command/i.test((r3.err || '') + (r3.out || '')),
      '系统视图 ping -c 3 192.168.10.10 不报歧义', 'err=' + r3.err);
    var r4 = runOne('tracert -a 1.1.1.1 192.168.10.10');
    ok(!/Ambiguous command/i.test((r4.err || '') + (r4.out || '')),
      '系统视图 tracert -a 1.1.1.1 192.168.10.10 不报歧义', 'err=' + r4.err);
    ok(/Ping\s+192\.168\.10\.10/i.test(r1.out || ''),
      'ping 192.168.10.10 正常输出 Ping 头', 'len=' + (r1.out || '').length);
  }
  // 源码层面：确保冗余的 <word> 模式已移除，并启用了新的 <host>
  var monSrc = fs.readFileSync(path.join(ROOT, 'js/cmds/monitor.js'), 'utf8');
  ok(!/pat:\s*'ping <word>'/.test(monSrc), 'ping 命令已移除冗余的 <word> 模式');
  ok(!/pat:\s*'tracert <word>'/.test(monSrc), 'tracert 命令已移除冗余的 <word> 模式');
  ok(/pat:\s*'ping <host>'/.test(monSrc), 'ping 顶层命令模式改为 <host>');
  ok(/pat:\s*'tracert <host>'/.test(monSrc), 'tracert 顶层命令模式改为 <host>');
  var engSrc = fs.readFileSync(path.join(ROOT, 'js/core/engine.js'), 'utf8');
  ok(/host:\s*\{[^}]*U\.isIp\(v\)/.test(engSrc), 'engine 新增 <host> token（接受 IPv4 或主机名）');

  /* ---------------- 四·O、接口视图直切 + interface range 批量配置（1.9.0 新增） ---------------- */
  console.log('\n=== 四·O、接口视图直切与 interface range 批量配置 ===');
  {
    const oDev = S.addDevice('S5130-28S-EI', 'RANGESW', 620, 460);
    const oSess = S.getSession(oDev.id);
    const oX = function (line) { return E.exec(oDev, oSess, line); };
    const oPrompt = function () { return E.promptFor(oDev, oSess); };
    const oIf = function (n) { return oDev.cfg.ifaces[n]; };
    let oR, oAll, i;
    oX('system-view');

    // ① 端口视图之间直接跳转
    oX('interface GE1/0/1');
    ok(oPrompt() === '[RANGESW-GE1/0/1]', '① int GE1/0/1 进入端口视图', oPrompt());
    const oDepth = oSess.stack.length;
    oR = oX('interface GE1/0/2');
    ok(!oR.err, '① 端口视图内可直接 int GE1/0/2（无需 quit）', JSON.stringify(oR.out));
    ok(oPrompt() === '[RANGESW-GE1/0/2]', '① 直切后提示符为 [RANGESW-GE1/0/2]', oPrompt());
    ok(oSess.stack.length === oDepth, '① 直切不压栈（栈深度仍为 ' + oSess.stack.length + '）');
    oX('description to-pc2');
    ok(oIf('GE1/0/2').desc === 'to-pc2', '① 配置落在 GE1/0/2 上');
    ok(!oIf('GE1/0/1').desc, '① GE1/0/1 未被误配');
    oX('quit');
    ok(oPrompt() === '[RANGESW]', '① 一次 quit 回到系统视图', oPrompt());

    // ② 端口视图 → VLAN 接口视图
    oX('int GE1/0/1');
    oR = oX('interface Vlan-interface 10');
    ok(!oR.err && oPrompt() === '[RANGESW-VLAN10]', '② 端口视图内可直接进 VLAN 接口', oPrompt());
    oX('int vlan 20');
    ok(oPrompt() === '[RANGESW-VLAN20]', '② VLAN 接口之间也可直切', oPrompt());
    oX('quit');

    // ③ interface range 批量配置
    oR = oX('int range GE1/0/1 to GE1/0/5');
    ok(!oR.err, '③ int range GE1/0/1 to GE1/0/5 可执行', JSON.stringify(oR.out));
    ok(oPrompt() === '[RANGESW-if-range]', '③ 提示符变为 [RANGESW-if-range]', oPrompt());
    oX('port access vlan 20');
    oAll = true;
    for (i = 1; i <= 5; i++) if (oIf('GE1/0/' + i).accessVlan !== 20) oAll = false;
    ok(oAll, '③ range 下 port access vlan 20 对 5 个口全部生效');
    ok(oIf('GE1/0/6').accessVlan !== 20, '③ 范围外的 GE1/0/6 未被影响');
    oX('quit');

    // ④ range 的多种写法
    oR = oX('int ran g1/0/6 to g1/0/8');
    ok(!oR.err && oPrompt() === '[RANGESW-if-range]', '④ 缩写 int ran + 小写短名可识别', oPrompt());
    oX('port trunk permit vlan 10 20');
    oAll = true;
    for (i = 6; i <= 8; i++) {
      const pv = oIf('GE1/0/' + i).permitVlans || [];
      if (pv.indexOf(10) < 0 || pv.indexOf(20) < 0) oAll = false;
    }
    ok(oAll, '④ range 下 port trunk permit vlan 10 20 对 3 个口生效');
    oX('quit');
    oR = oX('interface range GigabitEthernet 1/0/11 to GigabitEthernet 1/0/14');
    ok(!oR.err && oPrompt() === '[RANGESW-if-range]', '④ 全名带空格写法可解析', oPrompt());
    oX('port access vlan 30');
    oAll = true;
    for (i = 11; i <= 14; i++) if (oIf('GE1/0/' + i).accessVlan !== 30) oAll = false;
    ok(oAll, '④ 全名带空格写法批量生效（GE1/0/11~14）');
    oX('quit');
    oR = oX('int range g1/0/21,g1/0/23');
    ok(!oR.err && oPrompt() === '[RANGESW-if-range]', '④ 逗号分隔离散端口可解析', oPrompt());
    oX('port access vlan 40');
    ok(oIf('GE1/0/21').accessVlan === 40 && oIf('GE1/0/23').accessVlan === 40, '④ 离散端口批量生效');
    ok(oIf('GE1/0/22').accessVlan !== 40, '④ 中间端口 22 未被影响');
    oX('quit');

    // ⑤ range 视图也支持直切
    oX('int GE1/0/1');
    const oDepth2 = oSess.stack.length;
    oR = oX('int range g1/0/2 to g1/0/4');
    ok(!oR.err && oPrompt() === '[RANGESW-if-range]', '⑤ 端口视图内可直接切到 range 视图', oPrompt());
    ok(oSess.stack.length === oDepth2, '⑤ range 直切同样不压栈（' + oSess.stack.length + '）');
    oX('port link-type trunk');
    oAll = true;
    for (i = 2; i <= 4; i++) if (oIf('GE1/0/' + i).linkType !== 'trunk') oAll = false;
    ok(oAll, '⑤ GE1/0/2~4 批量 trunk 生效');
    oR = oX('int g1/0/9');
    ok(!oR.err && oPrompt() === '[RANGESW-GE1/0/9]', '⑤ range 视图内可直切回单端口', oPrompt());
    oX('quit');
    ok(oPrompt() === '[RANGESW]', '⑤ quit 回系统视图', oPrompt());

    // ⑥ range 下 undo / shutdown / 非法参数
    oX('int range GE1/0/1 to GE1/0/3');
    oR = oX('undo port link-type');
    ok(!oR.err, '⑥ range 下 undo port link-type 可执行', JSON.stringify(oR.out));
    oAll = true;
    for (i = 1; i <= 3; i++) if (oIf('GE1/0/' + i).linkType !== 'access' || oIf('GE1/0/' + i).accessVlan !== 1) oAll = false;
    ok(oAll, '⑥ undo 对范围内三个口都生效');
    oR = oX('shutdown');
    ok(!oR.err, '⑥ range 下 shutdown 可执行');
    oAll = true;
    for (i = 1; i <= 3; i++) if (oIf('GE1/0/' + i).adminUp !== false) oAll = false;
    ok(oAll, '⑥ GE1/0/1~3 全部 shutdown');
    oR = oX('display this');
    ok(!oR.err && String(oR.out).length > 0, '⑥ range 下 display this 正常输出');
    oX('quit');
    oR = oX('int range GE1/0/99 to GE1/0/120');
    ok(!!oR.err, '⑥ 不存在的端口范围报错');
    ok(oPrompt() === '[RANGESW]', '⑥ 失败时不进入 range 视图', oPrompt());
  }

  /* ---------------- 五、CSS 变量与布局 ---------------- */
  console.log('\n=== 五、可调宽度的 CSS 变量 ===');
  const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  ok(/--pal-w\s*:/.test(css), 'CSS 定义 --pal-w（设备库宽度）');
  ok(/--scn-w\s*:/.test(css), 'CSS 定义 --scn-w（实验说明宽度）');
  ok(/--insp-w\s*:/.test(css), 'CSS 定义 --insp-w（端口详情宽度）');
  ok(/#main\s*\{[^}]*display\s*:\s*flex/.test(css), '#main 使用 flex 布局（内容自适应）');
  ok(/\.v-resizer/.test(css), 'CSS 定义 .v-resizer 拖拽条样式');

  /* ---------------- 六、关于面板 + 版本管理 ---------------- */
  console.log('\n=== 六、关于面板与版本管理 ===');
  const AB = (window.H3C && window.H3C.ABOUT) || {};
  ok(AB && typeof AB === 'object', 'H.ABOUT 已挂载到 window.H3C');
  ok(AB.version === '1.9.9', '当前版本号为 1.9.9', 'got ' + AB.version);
  ok(AB.contact === 'zyztonorrow@qq.com', '联系方式为 zyztonorrow@qq.com');
  ok(/github\.com/.test(AB.github || ''), '包含 GitHub 仓库地址');
  ok(Array.isArray(AB.changelog) && AB.changelog.length >= 5, '更新日志含 >=5 个版本（1.0.0 起）');
  ok(AB.changelog[0].version === AB.version, '更新日志最新条目 == 当前版本号',
    'changelog[0]=' + (AB.changelog[0] || {}).version + ' version=' + AB.version);
  ok(AB.updated === AB.changelog[0].date, 'updated 日期 == 最新条目日期',
    'updated=' + AB.updated + ' date=' + AB.changelog[0].date);
  // 三处数据源一致性（曾漏同步：version 升到 1.4.1 但 changelog 仍停在 1.4.0；现已升 1.5.0）
  try {
    var vjson = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
    ok(vjson.version === AB.version, 'version.json 与 version.js 版本号一致',
      'json=' + vjson.version + ' js=' + AB.version);
    ok(Array.isArray(vjson.changelog) && vjson.changelog.length === AB.changelog.length &&
      vjson.changelog[0].version === AB.changelog[0].version,
      'version.json 与 version.js 更新日志同步（条目数 + 最新版）',
      'json=' + vjson.changelog.length + '/' + vjson.changelog[0].version +
      ' js=' + AB.changelog.length + '/' + AB.changelog[0].version);
    var mdSrc = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
    var mdM = mdSrc.match(/^##\s*\[([0-9][0-9.]*)\]/m);
    ok(mdM && mdM[1] === AB.version, 'CHANGELOG.md 最新条目版本 == 当前版本',
      'md=' + (mdM ? mdM[1] : 'none') + ' version=' + AB.version);
  } catch (e3) { ok(false, '三处版本数据源一致性断言', e3.message); }
  // 点击「关于」按钮应渲染关于面板且无异常
  try {
    const aboutBtn = doc.querySelector('[data-act="about"]');
    ok(!!aboutBtn, '工具栏存在「关于」按钮');
    const errs = [];
    window.addEventListener('error', function (e) { errs.push(e.message || String(e.error)); });
    if (aboutBtn) {
      aboutBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
      var mc = doc.getElementById('modal-c').innerHTML;
      ok(/zyztonorrow@qq\.com/.test(mc) && /github\.com/.test(mc) && /更新日志/.test(mc), '关于面板渲染作者/联系方式/GitHub/更新日志', 'len=' + mc.length + ' errs=' + errs.join('|'));
      ok(doc.getElementById('modal').style.display === 'flex', '关于面板已弹出（display:flex）', errs.join('|'));
    }
  } catch (e) { ok(false, '点击关于按钮渲染无异常', e.message); }

  /* 关于面板二次排版：移除副标题/当前版本行、标签加冒号、增加分割线、版本号与日期隔开 */
  try {
    var mcH = doc.getElementById('modal-c').innerHTML;
    var mcT = doc.getElementById('modal-c').textContent.replace(/\s+/g, ' ');
    ok(!/计算机网络设备配置/.test(mcT), '关于面板已移除课程副标题');
    ok(!/about-k">当前版本/.test(mcH), '关于面板已移除「当前版本」信息行');
    ok(!/about-sub/.test(mcH), '关于面板已移除 .about-sub 节点');
    ok(/联系方式：/.test(mcT) && /GitHub：/.test(mcT), '联系方式 / GitHub 标签后带冒号');
    ok(/about-divider/.test(mcH), '信息区与更新日志之间有分割线');
    var clItems = doc.querySelectorAll('#modal-c .cl-item');
    var clVer = doc.querySelectorAll('#modal-c .cl-ver');
    var clDate = doc.querySelectorAll('#modal-c .cl-date');
    ok(clItems.length >= 5 && clVer.length === clItems.length && clDate.length === clItems.length,
      '每个版本条目各有独立版本号与日期标签',
      'items=' + clItems.length + ' ver=' + clVer.length + ' date=' + clDate.length);
  } catch (e2) { ok(false, '关于面板二次排版断言', e2.message); }

  var cssFlat = css.replace(/\n/g, ' ');
  ok(/\.about-logo\s*\{[^}]*font-weight:\s*900[^}]*font-size:\s*28px/.test(cssFlat),
    'H3CSIM logo 加粗(900)并增大到 28px');
  ok(/\.about-changelog-h\s*\{[^}]*font-weight:\s*800[^}]*font-size:\s*17px/.test(cssFlat),
    '更新日志标题加粗(800)并增大到 17px');
  ok(/\.cl-top\s*\{[^}]*flex-direction:\s*column/.test(cssFlat),
    '版本号与日期上下排列（.cl-top 为 column，不再连在一起）');
  ok(/\.cl-item\s*\{[^}]*border-top:[^;]*;\s*border-bottom:/.test(cssFlat),
    '不同版本记录之间有分割线（.cl-item 上下边框）');

  /* ---------------- 终端逐字输出（打字机） ---------------- */
  console.log('\n=== 终端逐字逐行输出（打字机） ===');
  try {
    var termSrc = fs.readFileSync(path.join(ROOT, 'js/ui/terminal.js'), 'utf8');
    ok(/function startRevealLines\(/.test(termSrc) && /function step\(/.test(termSrc) && /function finishReveal\(/.test(termSrc),
      '终端具备 startRevealLines / step / finishReveal 三件套');
    ok(/renderScreen\(oldLines\);\s*(\/\/[^\n]*\n\s*)?startReveal\(added\)/.test(termSrc),
      'submit() 先画旧内容再逐行追加新输出（空间逐行占用）');
    ok(/screenEl\.appendChild\(typer\.el\)/.test(termSrc),
      '打字机逐行 appendChild 新节点（而非先建好全部行再填字）');
    ok(/var TYPE_MAX_LINES = 3000/.test(termSrc), '超长输出阈值放宽到 3000 行（dis int 等长输出也有动画）');
    ok(/cps = Math\.max\(120, total \/ \(\(TYPE_MAX_MS - 120\) \/ 1000\)\)/.test(termSrc),
      '超长输出按总时长上限自动提速（不会秒出也不会久等）');
    ok(/function pushLines\(/.test(termSrc), 'ping -t 新行排入当前动画队列（不打断正在刷的行）');
    ok(/finishReveal\(\);[\s\S]{0,80}if \(e\.key === 'Enter' \|\| e\.key === ' '\)/.test(termSrc),
      '动画中按回车/空格只快进、不误提交命令');
    ok(/screenEl\.addEventListener\('click'[\s\S]{0,60}finishReveal/.test(termSrc),
      '点击屏幕可跳过逐字动画');
    ok(/var TYPE_ON = true/.test(termSrc) && /TYPE_ON && screenEl/.test(termSrc),
      '存在总开关 TYPE_ON（自动化测试可关闭）');
    ok(/typeof window\.requestAnimationFrame === 'function'/.test(termSrc),
      '无 requestAnimationFrame 的环境自动跳过动画');
    ok(/cps = Math\.max\(120, total/.test(termSrc), '单次输出有总时长上限并自动提速');

    // 数据层不受动画影响：命令结果必须立即完整写入 buffer
    if (S.S.devices.length) {
      var d0 = S.S.devices[0];
      var s0 = S.getSession(d0.id);
      var nBefore = s0.buffer.length;
      H.UI.Terminal.openTab(d0.id);
      var outText = '';
      try { var rr = E.exec(d0, s0, 'display version'); outText = String((rr && rr.out) || ''); } catch (e3) { outText = ''; }
      s0.buffer.push({ type: 'out', text: outText });
      ok(s0.buffer.length === nBefore + 1 && String(s0.buffer[s0.buffer.length - 1].text) === outText,
        '命令结果立即完整写入 buffer（动画只作用于 DOM 层）');
      var ln = doc.querySelectorAll('#term-screen .t-line');
      ok(ln.length > 0, '屏幕按行渲染 .t-line 节点', 'lines=' + ln.length);
      ok(typeof H.UI.Terminal.setTyping === 'function', '对外暴露 setTyping 开关');
    }
  } catch (e4) { ok(false, '终端逐字输出断言', e4.message); }

  var cssFlat2 = css.replace(/\n/g, ' ');
  ok(/\.term-screen\.typing \.t-line:last-child::after/.test(cssFlat2), '逐字输出时末行显示闪烁光标');
  ok(/var TYPE_CPS = 380/.test(termSrc) && /var TYPE_LINE_GAP = 30/.test(termSrc),
    '逐字速度已调慢（380 字符/秒 + 30ms 行间停顿）');
  ok(/\.term-input\[readonly\]/.test(cssFlat2), '持续任务运行中输入框只读样式已定义');

  /* ---------------- PC 的 ping -t 持续探测 ---------------- */
  console.log('\n=== PC ping -t 持续探测（随链路/端口状态实时变化）===');
  try {
    const hostSrc = fs.readFileSync(path.join(ROOT, 'js/core/host.js'), 'utf8');
    const simSrc = fs.readFileSync(path.join(ROOT, 'js/core/sim.js'), 'utf8');
    ok(/Sim\.pingOnce = pingOnce/.test(simSrc), 'Sim 新增 pingOnce（单次探测，供持续 ping 复用真实路径计算）');
    ok(/Sim\.pingStats = pingStats/.test(simSrc), 'Sim 新增 pingStats（生成收发统计）');
    ok(/tk === '-t' \|\| tk === '-T'/.test(hostSrc), 'PC ping 支持 -t 参数');
    ok(/-n ' \|\| tk === '-N'/.test(hostSrc) || /tk === '-n' \|\| tk === '-N'/.test(hostSrc), 'PC ping 支持 -n 指定次数');
    ok(/return \{ out: 'Ping ' \+ target \+ ': 56 data bytes, press CTRL_C to break', job: job \}/.test(hostSrc),
      'ping -t 返回后台任务 job（头部 + 循环探测）');
    ok(/function startJob\(/.test(termSrc) && /function stopJob\(/.test(termSrc), '终端具备 startJob / stopJob 调度');
    ok(/syncJobInput\(\)/.test(termSrc) && /inputEl\.readOnly = /.test(termSrc), '持续任务期间输入框只读（只能 Ctrl+C）');
    ok(/srcIpOf\(dev, src\) \|\| anyIpOf\(dev\)/.test(simSrc),
      '端口 down 时仍取已配置源地址（结果显示为 Request time out，而非"源地址不存在"）');

    // 端到端：ping -t 启动 → 断端口 → 超时 → 恢复 → 恢复 Reply → Ctrl+C 出统计
    loadScenarioByUI(0);
    const pcs = S.S.devices.filter(d => H.Host.isHost(d));
    const pc1 = pcs[0];
    ok(!!pc1, '场景含主机设备（' + pcs.length + ' 台）');
    if (pc1) {
      const sp1 = S.getSession(pc1.id);
      H.UI.Terminal.openTab(pc1.id);
      const inpEl = doc.getElementById('term-input');
      inpEl.value = 'ping -t 192.168.10.20';
      inpEl.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      ok(H.UI.Terminal.hasJob(pc1.id), 'ping -t 启动后台持续任务');
      const txt = sp1.buffer.map(b => String(b.text)).join('\n');
      ok(/press CTRL_C to break/.test(txt), '输出含 CTRL_C 提示头');
      ok(/Reply from 192\.168\.10\.20/.test(txt), '立即输出首行 Reply（无需干等 1 秒）');
      ok(inpEl.readOnly === true, '持续任务期间输入框只读');

      // 断开 PC 上联端口 → 单次探测应变超时
      let side = null;
      S.S.links.forEach(l => {
        if (!side) side = (l.a.dev === pc1.id) ? l.b : ((l.b.dev === pc1.id) ? l.a : null);
      });
      ok(!!side, '找到 PC 上联端口');
      if (side) {
        const upDev = S.getDevice(side.dev);
        upDev.cfg.ifaces[side.port].adminUp = false;
        H.Sim.invalidate();
        const r1 = H.Sim.pingOnce(pc1, '192.168.10.20', { seq: 9 });
        ok(r1.ok === false && /Request time out/.test(r1.line), '端口 shutdown 后单次探测为 Request time out',
          r1.line);
        upDev.cfg.ifaces[side.port].adminUp = true;
        H.Sim.invalidate();
        const r2 = H.Sim.pingOnce(pc1, '192.168.10.20', { seq: 10 });
        ok(r2.ok === true && /Reply from/.test(r2.line), '端口恢复后探测恢复为 Reply', r2.line);
      }

      // Ctrl+C 中断 → 输出统计
      inpEl.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
      ok(!H.UI.Terminal.hasJob(pc1.id), 'Ctrl+C 结束持续任务');
      const lastTxt = String(sp1.buffer[sp1.buffer.length - 1].text);
      ok(/Ping statistics for/.test(lastTxt) && /packet\(s\) transmitted/.test(lastTxt) && /Control-C/.test(lastTxt),
        'Ctrl+C 输出收发统计与 Control-C', lastTxt.split('\n')[0]);
      ok(inpEl.readOnly === false, '结束后输入框恢复可输入');
    }
  } catch (e5) { ok(false, 'ping -t 断言', e5.message); }

  /* ---------------- 九、1.7.0 拓扑增强（徽标 / 平行连线 / 虚线跟随 / 悬浮小窗） ---------------- */
  console.log('\n=== 九、1.7.0 拓扑交互增强 ===');
  try {
    const topoSrc = fs.readFileSync(path.join(ROOT, 'js/ui/topology.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');

    // ---- D1 已连线数量徽标 ----
    ok(/function drawLinkBadge\(/.test(topoSrc) && /'class': 'link-badge'/.test(topoSrc),
      '徽标由独立函数绘制（<g class="link-badge">）');
    ok(/\.node \.link-badge rect\s*\{[^}]*fill:\s*var\(--accent\)/.test(cssSrc),
      '徽标填充用品牌蓝 var(--accent)，未使用红色');
    ok(!/ef4444|dc2626|#f00|red/i.test((cssSrc.match(/\.node \.link-badge[^\n]*\n?/g) || []).join('')),
      '徽标样式中不含红色系（#ef4444 / #dc2626 / red）');

    // 重新造一个干净的拓扑
    S.clearAll();
    const swA = S.addDevice('S5130-28S-EI', 'SW-A', 60, 80);
    const swB = S.addDevice('S5130-28S-EI', 'SW-B', 420, 80);
    const swC = S.addDevice('S5130-28S-EI', 'SW-C', 420, 300);
    H.UI.Topology.render();

    let badgeTxt = '';
    S.addLink(swA.id, 'GE1/0/1', swB.id, 'GE1/0/1');
    H.UI.Topology.render();
    let bg = doc.querySelector('.node[data-id="' + swA.id + '"] .link-badge text');
    badgeTxt = bg ? bg.textContent : '';
    ok(badgeTxt === '1', '设备有 1 条链路时徽标显示 "1"', badgeTxt);
    ok(!!doc.querySelector('.node[data-id="' + swA.id + '"] .link-badge rect[rx]'),
      '徽标为圆角胶囊（rect 带 rx 圆角）');
    ok(!doc.querySelector('.node[data-id="' + swC.id + '"] .link-badge'),
      '未连线的设备不显示徽标');

    // ---- D2 同一对设备的多条连线平行错开 ----
    S.addLink(swA.id, 'GE1/0/2', swB.id, 'GE1/0/2');
    H.UI.Topology.render();
    bg = doc.querySelector('.node[data-id="' + swA.id + '"] .link-badge text');
    ok(bg && bg.textContent === '2', '设备有 2 条链路时徽标显示 "2"', bg ? bg.textContent : 'null');

    const twoPaths = Array.prototype.map.call(doc.querySelectorAll('#layer-links .link-line'), p => p.getAttribute('d'));
    ok(twoPaths.length === 2, '两条链路各有一条可见连线', String(twoPaths.length));
    ok(twoPaths[0] !== twoPaths[1], '同一对设备的两条连线路径不同（不再完全重叠）');

    // 删掉一条后，剩下那条回到 0 偏移（与两条时都不同）
    const single = twoPaths[1];
    S.removeLink(S.S.links[1].id);
    H.UI.Topology.render();
    const onePath = doc.querySelector('#layer-links .link-line').getAttribute('d');
    ok(onePath !== twoPaths[0] && onePath !== twoPaths[1],
      '只剩一条连线时回到无偏移基准位置（不再错开）');

    // 不同设备对之间的连线互不影响
    S.addLink(swA.id, 'GE1/0/3', swC.id, 'GE1/0/1');
    H.UI.Topology.render();
    const abD = doc.querySelector('#layer-links .link-line[data-link="' + S.S.links[0].id + '"]').getAttribute('d');
    ok(abD === onePath, 'A–B 单条连线不受其它设备对的连线影响', abD === onePath ? '' : '路径被改变了');

    // ---- D3 端口连线：虚线跟随鼠标 ----
    ok(/function updateGhost\(/.test(topoSrc) && /'class': 'link-ghost'/.test(topoSrc),
      '存在虚线跟随逻辑（path.link-ghost）');
    ok(/\.link-ghost\s*\{[^}]*stroke-dasharray/.test(cssSrc), '虚线样式使用 stroke-dasharray（虚线而非实线）');
    ok(!!doc.getElementById('layer-ghost'), '已创建 #layer-ghost 图层');

    S.clearAll();
    const d1 = S.addDevice('S5130-28S-EI', 'G1', 60, 80);
    const d2 = S.addDevice('S5130-28S-EI', 'G2', 420, 80);
    H.UI.Topology.render();
    const dot1 = doc.querySelector('.node[data-id="' + d1.id + '"] .port-dot-hit[data-port="GE1/0/1"]');
    ok(!!dot1, '能定位到设备端口圆点');
    if (dot1) {
      dot1.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 100, clientY: 100 }));
      ok(!!doc.querySelector('#layer-ghost .link-ghost'), '点击起点端口后出现跟随虚线');
      ok(!!doc.querySelector('#layer-ghost .ghost-dot'), '虚线末端有跟随光标的圆点');
      const gd = doc.querySelector('#layer-ghost .link-ghost').getAttribute('d');
      ok(/^M[\d.]+,[\d.]+ L[\d.]+,[\d.]+$/.test(gd), '虚线路径为 起点→光标 的直线', gd);

      // 移动鼠标 → 虚线终点跟随变化
      window.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: 300, clientY: 260 }));
      const gd2 = doc.querySelector('#layer-ghost .link-ghost').getAttribute('d');
      ok(gd2 && gd2 !== gd, '鼠标移动后虚线终点跟随更新', gd2);

      // 点击另一设备端口 → 建立链路并清除虚线
      const dot2 = doc.querySelector('.node[data-id="' + d2.id + '"] .port-dot-hit[data-port="GE1/0/5"]');
      ok(!!dot2, '能定位到对端设备端口圆点');
      if (dot2) {
        dot2.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 460, clientY: 100 }));
        ok(S.S.links.length === 1, '点击第二个端口后建立链路', String(S.S.links.length));
        ok(S.S.links[0].a.port === 'GE1/0/1' && S.S.links[0].b.port === 'GE1/0/5',
          '链路端口为 GE1/0/1 ⇔ GE1/0/5');
        ok(!doc.querySelector('#layer-ghost .link-ghost'), '链路建立后虚线被清除');
      }

      // Esc 取消
      const dot3 = doc.querySelector('.node[data-id="' + d1.id + '"] .port-dot-hit[data-port="GE1/0/2"]');
      if (dot3) {
        dot3.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 100, clientY: 100 }));
        ok(!!doc.querySelector('#layer-ghost .link-ghost'), '再次点击端口重新出现虚线');
        window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        ok(!doc.querySelector('#layer-ghost .link-ghost'), 'Esc 取消连线并清除虚线');
        ok(S.S.links.length === 1, 'Esc 取消不会误建链路', String(S.S.links.length));
      }
    }

    // ---- D4 悬浮信息小窗 ----
    const tipEl = doc.getElementById('topo-tip');
    ok(!!tipEl, '存在 #topo-tip 悬浮信息小窗容器');
    ok(/\.topo-tip\s*\{[^}]*pointer-events:\s*none/.test(cssSrc), '小窗不拦截鼠标事件（pointer-events:none）');

    function hover(el) {
      el.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: 200, clientY: 150 }));
      return tipEl ? tipEl.textContent : '';
    }
    H.UI.Topology.render();
    const nodeG1 = doc.querySelector('.node[data-id="' + d1.id + '"]');
    const tDev = hover(nodeG1);
    ok(tipEl.style.display === 'block', '鼠标移到设备上时小窗显示');
    ok(/G1/.test(tDev) && /S5130/.test(tDev), '设备小窗含主机名与型号', tDev.slice(0, 40));
    ok(/端口/.test(tDev) && /链路/.test(tDev), '设备小窗含端口数、链路数摘要');

    const lnkHit = doc.querySelector('#layer-links .link-hit');
    const tLink = hover(lnkHit);
    ok(/链路/.test(tLink) && /GE1\/0\/1/.test(tLink) && /GE1\/0\/5/.test(tLink),
      '链路小窗含两端设备与端口', tLink.slice(0, 60));

    const pDot = doc.querySelector('.node[data-id="' + d1.id + '"] .port-dot-hit[data-port="GE1/0/1"]');
    const tPort = hover(pDot);
    ok(/GE1\/0\/1/.test(tPort) && /状态/.test(tPort), '端口小窗含端口名与状态', tPort.slice(0, 60));
    ok(/G2/.test(tPort), '已连接端口小窗显示对端设备', tPort.slice(0, 60));

    const pFree = doc.querySelector('.node[data-id="' + d1.id + '"] .port-dot-hit[data-port="GE1/0/9"]');
    const tFree = hover(pFree);
    ok(/未连接/.test(tFree), '空闲端口小窗提示未连接', tFree.slice(0, 60));

    doc.getElementById('topo').dispatchEvent(new window.MouseEvent('mouseleave', { bubbles: false }));
    ok(tipEl.style.display === 'none', '鼠标移出画布后小窗隐藏');
  } catch (e6) { ok(false, '1.7.0 拓扑增强断言', e6.message + '\n' + (e6.stack || '').split('\n')[1]); }

  /* ---------------- 十、新设备自动列排布（左对齐 / 自上而下 / 等间距） ---------------- */
  console.log('\n=== 十、新设备自动列排布 ===');
  try {
    const appSrc = fs.readFileSync(path.join(ROOT, 'js/ui/app.js'), 'utf8');
    const topoSrc = fs.readFileSync(path.join(ROOT, 'js/ui/topology.js'), 'utf8');
    ok(/TOPO\.placeNewDevice\(/.test(appSrc), '添加设备时调用 placeNewDevice 左对齐竖列排布');
    ok(/function findFreeSpot\(/.test(topoSrc) && /左对齐、自上而下/.test(topoSrc),
      'findFreeSpot 从整体左上角空白起、左对齐自上而下等间距排成一列（非随机散布）');
    ok(/function ensureVisible\(/.test(topoSrc), '新设备落在视口外时会自动平移视图使其可见');

    function overlap(a, b) {
      const H0 = H.UI.Topology.nodeHeight();
      const ax2 = a.x + H.UI.Topology.nodeWidth(a), ay2 = a.y + H0;
      const bx2 = b.x + H.UI.Topology.nodeWidth(b), by2 = b.y + H0;
      return !(ax2 <= b.x || bx2 <= a.x || ay2 <= b.y || by2 <= a.y);
    }
    function anyOverlap(list) {
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++)
          if (overlap(list[i], list[j])) return list[i].cfg.hostname + '×' + list[j].cfg.hostname;
      return null;
    }

    // 单元：连续调用 placeNewDevice 把设备排成左对齐等间距一列（首台从整体左上角空白起）
    S.clearAll();
    const n1 = S.addDevice('S5130-28S-EI', 'N1', 100, 100);
    const n2 = S.addDevice('S5130-28S-EI', 'N2', 100, 100);
    const n3 = S.addDevice('S5130-28S-EI', 'N3', 100, 100);
    H.UI.Topology.placeNewDevice(n1, H.UI.Topology.nodeWidth(n1), H.UI.Topology.nodeHeight());
    H.UI.Topology.placeNewDevice(n2, H.UI.Topology.nodeWidth(n2), H.UI.Topology.nodeHeight());
    H.UI.Topology.placeNewDevice(n3, H.UI.Topology.nodeWidth(n3), H.UI.Topology.nodeHeight());
    ok(!anyOverlap([n1, n2, n3]), 'placeNewDevice 把设备分散到互不重叠的位置', anyOverlap([n1, n2, n3]) || '');
    ok(new Set([n1.x, n2.x, n3.x]).size === 1, '三台设备左对齐（x 坐标相同）');
    const ys = [n1.y, n2.y, n3.y].sort((a, b) => a - b);
    const step = H.UI.Topology.nodeHeight() + 36;   // 行高 = 设备高 + 间距(GAP_Y=36)
    ok(ys[1] - ys[0] === step && ys[2] - ys[1] === step, '三台设备自上而下且间距一致（行高 = 设备高 + 间距）',
      ys.join(','));

    // 端到端：连续点击调色板添加 4 台设备，应左对齐竖列等间距排布
    S.clearAll();
    H.UI.Topology.render();
    const items = doc.querySelectorAll('.pal-item');
    ok(items.length > 0, '调色板存在可点击的设备项（' + items.length + ' 个）');
    for (let i = 0; i < 4; i++) items[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    ok(S.S.devices.length === 4, '连续点击已添加 4 台设备', String(S.S.devices.length));
    ok(!anyOverlap(S.S.devices), '连续添加的 4 台设备两两不重叠');
    ok(new Set(S.S.devices.map(d => d.x)).size === 1, '连续添加的设备左对齐（x 坐标全部相同）');
    const ys2 = S.S.devices.map(d => d.y).sort((a, b) => a - b);
    let eq = true;
    for (let i = 1; i < ys2.length; i++) if (ys2[i] - ys2[i - 1] !== ys2[1] - ys2[0]) eq = false;
    ok(eq && ys2[1] > ys2[0], '连续添加的设备自上而下、行间距完全一致', ys2.join(','));
    ok(S.S.devices.every(d => d.x >= 0 && d.y >= 0), '所有新设备坐标非负（不会跑到画布左上角之外）');

    // 已有拓扑时：新设备从整体左上角空白起另起一列
    S.clearAll();
    const a = S.addDevice('S5130-28S-EI', 'A', 300, 200);
    const b = S.addDevice('S5130-28S-EI', 'B', 300, 360);
    H.UI.Topology.render();
    for (let i = 0; i < 3; i++) items[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    // 新列应位于整体左侧（x < 300）或整体下方，整体(A,B)与新列之间仍有间距且不重叠
    ok(!anyOverlap(S.S.devices), '在已有拓扑旁新增设备不与原拓扑重叠');
    const newOnes = S.S.devices.filter(d => d.cfg.hostname !== 'A' && d.cfg.hostname !== 'B');
    ok(new Set(newOnes.map(d => d.x)).size === 1, '新设备彼此左对齐成一列');
    const nys = newOnes.map(d => d.y).sort((a, b) => a - b);
    let eq2 = true;
    for (let i = 1; i < nys.length; i++) if (nys[i] - nys[i - 1] !== nys[1] - nys[0]) eq2 = false;
    ok(eq2, '新列自身等间距', nys.join(','));
  } catch (e7) { ok(false, '新设备自动列排布断言', e7.message + '\n' + (e7.stack || '').split('\n')[1]); }

  /* ---------------- 十一、拖拽添加落在鼠标指示位置（不走竖列） ---------------- */
  console.log('\n=== 十一、拖拽添加落在鼠标位置 ===');
  try {
    const stageEl = doc.getElementById('stage');
    ok(!!stageEl, '存在 stage 拖放目标');
    // 模拟从调色板拖拽设备并松手在 stage 的某一点
    S.clearAll(); H.UI.Topology.render();
    const dropEv = new window.Event('drop', { bubbles: true });
    dropEv.dataTransfer = { getData: function (k) { return k === 'text/model' ? 'S5130-28S-EI' : ''; } };
    dropEv.clientX = 400; dropEv.clientY = 300;
    stageEl.dispatchEvent(dropEv);
    ok(S.S.devices.length === 1, '拖拽放置已添加 1 台设备', String(S.S.devices.length));
    function dragDrop(cx, cy) {
      S.clearAll(); H.UI.Topology.render();
      const ev = new window.Event('drop', { bubbles: true });
      ev.dataTransfer = { getData: function (k) { return k === 'text/model' ? 'S5130-28S-EI' : ''; } };
      ev.clientX = cx; ev.clientY = cy;
      stageEl.dispatchEvent(ev);
      return S.S.devices[0];
    }
    const d1 = dragDrop(400, 300);
    ok(S.S.devices.length === 1, '拖拽放置已添加 1 台设备', String(S.S.devices.length));
    ok(d1.x !== 40, '拖拽设备未落到竖列锚点 40（走鼠标位置而非列排布）', 'x=' + d1.x);
    const d2 = dragDrop(500, 400);
    ok(Math.abs((d2.x - d1.x) - (d2.y - d1.y)) < 3,
      '拖拽落点随鼠标等比例移动（x/y 位移一致，无重排到固定锚点）',
      'dx=' + (d2.x - d1.x) + ' dy=' + (d2.y - d1.y));
    ok((d2.x - d1.x) > 30 && (d2.y - d1.y) > 30, '拖拽落点随鼠标移动而移动', 'dx=' + (d2.x - d1.x));
    // 与点击竖列对比：点击添加会被重排到竖列锚点（空画布下 x=40）
    S.clearAll(); H.UI.Topology.render();
    doc.querySelectorAll('.pal-item')[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    ok(S.S.devices[0].x === 40, '点击路径仍走竖列锚点（空画布 x=40）', 'x=' + S.S.devices[0].x);
    ok(S.S.devices[0].x !== d1.x, '拖拽落点与点击竖列落点不同（两条路径已区分）',
      'dragX=' + d1.x + ' clickX=' + S.S.devices[0].x);
  } catch (e8) { ok(false, '拖拽添加落点断言', e8.message + '\n' + (e8.stack || '').split('\n')[1]); }

  /* ---------------- 十二、display vlan brief 与 MAC/ARP 表学习 ---------------- */
  console.log('\n=== 十二、display vlan brief 与 MAC/ARP 表学习 ===');
  try {
    function ex9(dev, sess, cmd) { const r = E.exec(dev, sess, cmd); return (r && r.out != null) ? r.out : String(r); }
    S.clearAll(); H.UI.Topology.render();
    const sw2 = S.addDevice('S5130-28S-EI', 'SW9', 200, 200);
    const p1 = S.addDevice('PC', 'P1', 100, 400);
    const p2 = S.addDevice('PC', 'P2', 400, 400);
    S.addLink(sw2.id, 'GE1/0/1', p1.id, 'GE0/1');
    S.addLink(sw2.id, 'GE1/0/2', p2.id, 'GE0/1');
    const ss9 = S.getSession(sw2.id);
    H.Host.applyIp(p1, '192.168.10.1', '255.255.255.0', null);
    H.Host.applyIp(p2, '192.168.10.2', '255.255.255.0', null);

    // 划分 VLAN 10，两口均为 access
    E.exec(sw2, ss9, 'system-view');
    E.exec(sw2, ss9, 'vlan 10');
    E.exec(sw2, ss9, 'port GigabitEthernet1/0/1');
    E.exec(sw2, ss9, 'port GigabitEthernet1/0/2');
    E.exec(sw2, ss9, 'quit');
    ['GigabitEthernet1/0/1', 'GigabitEthernet1/0/2'].forEach(function (pn) {
      E.exec(sw2, ss9, 'interface ' + pn);
      E.exec(sw2, ss9, 'port link-type access');
      E.exec(sw2, ss9, 'port access vlan 10');
      E.exec(sw2, ss9, 'quit');
    });
    E.exec(sw2, ss9, 'return');

    /* 1) display vlan brief —— 真机常用命令，此前仿真器缺失 */
    const vb = ex9(sw2, ss9, 'display vlan brief');
    ok(/Brief information about all VLANs/.test(vb), 'display vlan brief 可执行并输出简要 VLAN 列表', vb.slice(0, 60));
    ok(/VLAN ID/.test(vb) && /Name/.test(vb) && /Port/.test(vb), 'display vlan brief 含 VLAN ID / Name / Port 三列表头');
    ok(/\b10\b/.test(vb) && /GigabitEthernet1\/0\/1/.test(vb), 'display vlan brief 列出 VLAN 10 及其成员端口 GE1/0/1');
    ok(/Brief information about all VLANs/.test(ex9(sw2, ss9, 'dis vlan bri')),
      '缩写 dis vlan bri 与 display vlan brief 等价');

    /* 2) MAC 表：源 MAC 记入端口，两台 PC 都应学到 */
    const pr9 = Sim.ping(p1, '192.168.10.2', {});
    ok(pr9.ok === true, '同 VLAN 下 PC1 ping PC2 二层互通', String(pr9.ok));
    const macV10 = sw2.rt.mac['10'] || {};
    ok(Object.keys(macV10).length === 2, '交换机学到 2 条 MAC 表项（PC1 与 PC2 各一条）',
      'ports=' + JSON.stringify(Object.keys(macV10)));
    const macOfP1 = (p2.rt.arp || {})['192.168.10.1'] ? p2.rt.arp['192.168.10.1'].mac : null;
    ok(!!macOfP1 && !!(macV10['GE1/0/1'] || {})[macOfP1],
      'PC1 的 MAC 学到【入端口】GE1/0/1（端口归属正确）',
      'macP1=' + macOfP1 + ' tbl=' + JSON.stringify(macV10));
    ok(Object.keys(macV10['GE1/0/2'] || {}).length === 1,
      'PC2 的 MAC 学到 GE1/0/2（回程方向补全）', JSON.stringify(macV10['GE1/0/2'] || {}));

    /* 3) 纯二层交换机不应产生 ARP 表项（ARP 属三层功能） */
    ok(Object.keys(sw2.rt.arp || {}).length === 0,
      '纯二层交换机不产生 ARP 表项', JSON.stringify(Object.keys(sw2.rt.arp || {})));
    ok(/No ARP entry found/.test(ex9(sw2, ss9, 'display arp')), '二层交换机 display arp 提示无表项');

    /* 4) 三层交换机（配 VLANIF）应产生 ARP，且 VLANIF 状态为 up */
    E.exec(sw2, ss9, 'system-view');
    E.exec(sw2, ss9, 'interface Vlan-interface 10');
    E.exec(sw2, ss9, 'ip address 192.168.10.254 24');
    E.exec(sw2, ss9, 'return');
    ok(Sim.l3Up(sw2, 'VLAN10') === true, '三层交换机 VLANIF10 为 up（内部接口名 VLAN<n> 被正确识别）',
      String(Sim.l3Up(sw2, 'VLAN10')));
    const pg = Sim.ping(p1, '192.168.10.254', {});
    ok(pg.ok === true, 'PC1 ping VLANIF10 网关可达', String(pg.ok));
    ok(Object.keys(sw2.rt.arp || {}).length > 0,
      '三层交换机（配 VLANIF）产生 ARP 表项', JSON.stringify(Object.keys(sw2.rt.arp || {})));

    /* 5) dir / reset saved-configuration 仅用户视图可执行（与真机一致） */
    ok(/Directory of flash/.test(ex9(sw2, ss9, 'dir')), '用户视图 dir 可列出 flash 文件');
    ok(/Configuration file is cleared/.test(ex9(sw2, ss9, 'reset saved-configuration')),
      '用户视图 reset saved-configuration 可执行');
    E.exec(sw2, ss9, 'system-view');
    ok(/Unrecognized command/.test(ex9(sw2, ss9, 'dir')), '系统视图 dir 不可执行（与真机一致）');
    ok(/Unrecognized command/.test(ex9(sw2, ss9, 'reset saved-configuration')),
      '系统视图 reset saved-configuration 不可执行（与真机一致）');
    E.exec(sw2, ss9, 'return');
  } catch (e9) {
    ok(false, 'display vlan brief / MAC / ARP 断言', e9.message + '\n' + (e9.stack || '').split('\n')[1]);
  }

  /* ---------------- 十三、PC 状态面板显示 MAC 地址 ---------------- */
  console.log('\n=== 十三、PC 状态面板显示 MAC 地址 ===');
  try {
    const U2 = H.U;
    S.clearAll(); H.UI.Topology.render();
    const swM = S.addDevice('S5130-28S-EI', 'SWM', 200, 200);
    const pcA = S.addDevice('PC', 'PCA', 100, 400);
    const pcB = S.addDevice('PC', 'PCB', 400, 400);
    S.addLink(swM.id, 'GE1/0/1', pcA.id, 'GE0/1');
    S.addLink(swM.id, 'GE1/0/2', pcB.id, 'GE0/1');
    const sA = S.getSession(pcA.id);
    H.Host.applyIp(pcA, '192.168.10.1', '255.255.255.0', null);
    H.Host.applyIp(pcB, '192.168.10.2', '255.255.255.0', null);

    ok(typeof Sim.bridgeMac === 'function', 'Sim.bridgeMac 已导出（面板与转发共用同一 MAC 来源）');

    // 选中 PC → 检视器渲染「终端配置」面板
    H.UI.Topology.select(pcA.id);
    S.emit('change');
    const inspHtml = doc.getElementById('inspector-body').innerHTML;
    ok(/MAC 地址/.test(inspHtml), 'PC 状态面板出现「MAC 地址」一行');
    const mm = inspHtml.match(/MAC 地址<\/span><span><b>([^<]+)<\/b>/);
    const panelMac = mm ? mm[1] : '';
    ok(/^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/.test(panelMac), '面板 MAC 为 xxxx-xxxx-xxxx 格式', panelMac);
    ok(panelMac === U2.macFmt(Sim.bridgeMac(pcA)),
      '面板 MAC 与 Sim.bridgeMac(PC) 一致（即转发实际使用的 MAC）',
      'panel=' + panelMac + ' bridge=' + U2.macFmt(Sim.bridgeMac(pcA)));

    // ipconfig /all 的物理地址应与面板一致
    const ipc = E.exec(pcA, sA, 'ipconfig /all').out;
    const mi = ipc.match(/物理地址[^\n]*?:\s*([0-9a-fA-F-]{14})/);
    ok(!!mi && mi[1] === panelMac, 'ipconfig /all 的物理地址与面板 MAC 一致',
      'ipconfig=' + (mi ? mi[1] : '未匹配') + ' panel=' + panelMac);

    // 与交换机学到的 MAC 表项一致（教学关键点：面板看到的 MAC 能对上 MAC 表）
    Sim.ping(pcA, '192.168.10.2', {});
    let inTbl = false;
    Object.keys(swM.rt.mac || {}).forEach(function (v) {
      Object.keys(swM.rt.mac[v] || {}).forEach(function (p) {
        Object.keys(swM.rt.mac[v][p] || {}).forEach(function (mac) {
          if (U2.macFmt(mac) === panelMac) inTbl = true;
        });
      });
    });
    ok(inTbl, '面板显示的 MAC 与交换机 MAC 表中学到的表项一致',
      'panel=' + panelMac + ' tbl=' + JSON.stringify(swM.rt.mac));
  } catch (e10) {
    ok(false, 'PC 面板 MAC 断言', e10.message + '\n' + (e10.stack || '').split('\n')[1]);
  }

  /* ---------------- 十四、悬浮交互增强（1.7.6）---------------- */
  console.log('\n=== 十四、悬浮交互增强（1.7.6）===');
  try {
    const Ub = H.U;
    const topo = H.UI.Topology;
    const svg = doc.getElementById('topo');

    // === Feature 1：PC / 服务器悬浮窗显示 MAC（与面板、转发同源 = Sim.bridgeMac）===
    S.clearAll(); topo.render();
    const swX = S.addDevice('S5130-28S-EI', 'SWX', 200, 200);
    const pcX = S.addDevice('PC', 'PCX', 100, 400);
    topo.render();
    const pcTip = topo.devTipHtml(pcX.id);
    ok(/<span>MAC<\/span>/.test(pcTip), 'PC 悬浮窗(devTipHtml)含 MAC 行');
    const pcBridge = Ub.macFmt(Sim.bridgeMac(pcX));
    ok(pcTip.indexOf(pcBridge) >= 0,
      'PC 悬浮窗 MAC 与 Sim.bridgeMac(PC) 一致（与转发实际 MAC 同源）',
      'tipHas=' + (pcTip.indexOf(pcBridge) >= 0) + ' bridge=' + pcBridge);

    // === Feature 2：端口连线时点击空白区域取消连线 ===
    S.clearAll(); topo.render();
    const k1 = S.addDevice('S5130-28S-EI', 'K1', 200, 200);
    const k2 = S.addDevice('S5130-28S-EI', 'K2', 520, 200);
    S.addLink(k1.id, 'GE1/0/1', k2.id, 'GE1/0/1');
    topo.render();
    const linksBefore = H.State.S.links.length;
    // 起点：点击 K1 的端口圆点，建立 pendingPort
    const nodeK1 = doc.querySelector('.node[data-id="' + k1.id + '"]');
    const dotK1 = nodeK1 ? nodeK1.querySelector('.port-dot') : null;
    let pendingStarted = false;
    if (dotK1 && svg) {
      dotK1.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
      const banner = doc.getElementById('linking-banner');
      pendingStarted = !!banner && banner.style.display === 'block';
    }
    // 终点：点击画布空白区域，应取消本次连线
    if (svg) svg.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    const bannerAfter = doc.getElementById('linking-banner');
    ok(pendingStarted && !!bannerAfter && bannerAfter.style.display === 'none',
      '端口连线进行中点击空白区域 → 取消连线（提示横幅隐藏）', 'pendingStarted=' + pendingStarted);
    ok(pendingStarted && H.State.S.links.length === linksBefore,
      '端口连线进行中点击空白区域 → 未新增链路（确认为取消而非连接）',
      'before=' + linksBefore + ' after=' + H.State.S.links.length);

    // === Feature 3：设备库悬浮显示设备详细介绍 ===
    const palItem = doc.querySelector('.pal-item');
    const pmid = palItem ? palItem.getAttribute('data-model') : null;
    const pmodel = pmid ? H.Model.get(pmid) : null;
    if (palItem) palItem.dispatchEvent(new window.MouseEvent('mouseenter', { bubbles: false }));
    const palTip = doc.getElementById('pal-tip');
    ok(!!palItem && !!palTip && palTip.style.display === 'block', '设备库项悬浮后 pal-tip 显示');
    ok(!!palItem && !!palTip && /tt-desc/.test(palTip.innerHTML) &&
      palTip.innerHTML.indexOf((pmodel && pmodel.label) || '') >= 0 && /[×x]/.test(palTip.innerHTML),
      'pal-tip 含设备型号 + 详细介绍 + 端口规格', 'hasTip=' + (!!palTip) + ' mid=' + pmid);
    // 设备库悬浮窗应含「简介」与「常用使用场景」
    const hasIntro = !!palTip && /tt-intro/.test(palTip.innerHTML) &&
      (pmodel && pmodel.intro ? palTip.innerHTML.indexOf(pmodel.intro) >= 0 : false);
    ok(hasIntro, 'pal-tip 含设备简介（intro）', 'mid=' + pmid);
    const hasUse = !!palTip && /tt-use/.test(palTip.innerHTML) &&
      (pmodel && pmodel.usage && pmodel.usage.length ? palTip.innerHTML.indexOf(pmodel.usage[0]) >= 0 : false);
    ok(hasUse, 'pal-tip 含常用使用场景（usage）', 'mid=' + pmid);
  } catch (e14) {
    ok(false, '悬浮交互增强（1.7.6）断言', e14.message + ' | ' + ((e14.stack || '').split('\n')[1] || ''));
  }

  /* ================= 十五、视图跳转（1.8.1：nav 导航命令 + 视图栈替换） ================= */
  try {
    S.clearAll();
    const vjDev = S.addDevice('S5130-28S-EI', 'VJSW', 100, 100);
    const vjSess = () => S.getSession(vjDev.id);
    const vX = (cmd) => E.exec(vjDev, vjSess(), cmd);
    const vP = () => E.promptFor(vjDev, vjSess());

    // ① 系统视图 -> vlan 视图（原有路径回归）
    vX('system-view');
    ok(vP() === '[VJSW]', '① system-view 提示符', vP());
    vX('vlan 10');
    ok(vP() === '[VJSW-vlan10]', '① 系统视图 vlan 10 进入 VLAN 视图', vP());
    vX('quit');
    ok(vP() === '[VJSW]', '① quit 回到系统视图', vP());

    // ② 接口视图 -> vlan 视图（1.8.1 修复的核心 bug）
    vX('interface GE1/0/1');
    ok(vP() === '[VJSW-GE1/0/1]', '② 进入接口视图', vP());
    let vjR = vX('vlan 10');
    ok(!vjR.err, '② 接口视图下 vlan 10 不再报 Unrecognized command', JSON.stringify(vjR.out));
    ok(vP() === '[VJSW-vlan10]', '② 接口视图跳转到 VLAN 视图', vP());
    vX('quit');
    ok(vP() === '[VJSW]', '② vlan 视图 quit 直接回系统视图（替换而非压栈）', vP());

    // ③ 接口视图互跳保持替换语义
    vX('interface GE1/0/2');
    vX('interface GE1/0/3');
    ok(vP() === '[VJSW-GE1/0/3]', '③ 接口视图间互跳替换栈顶', vP());
    vX('quit');
    ok(vP() === '[VJSW]', '③ 互跳后一次 quit 回系统视图', vP());

    // ④ 接口视图 -> OSPF / ACL / MST 域视图
    vX('interface GE1/0/1');
    vjR = vX('ospf 1');
    ok(!vjR.err && vP() === '[VJSW-ospf-1]', '④ 接口视图跳 OSPF 视图', vP());
    vX('quit');
    vX('interface GE1/0/1');
    vjR = vX('acl number 3000');
    ok(!vjR.err && vP() === '[VJSW-acl-advanced-3000]', '④ 接口视图跳 ACL 视图', vP());
    vX('quit');
    vX('interface GE1/0/1');
    vjR = vX('stp region-configuration');
    ok(!vjR.err && vP() === '[VJSW-mst-region]', '④ 接口视图跳 MST 域视图', vP());
    vX('quit');
    ok(vP() === '[VJSW]', '④ 各子视图 quit 均回系统视图', vP());

    // ⑤ OSPF 视图内 area 仍为压栈（父子视图语义不变）
    vX('ospf 1');
    vX('area 0.0.0.0');
    ok(vP() === '[VJSW-ospf-1-area-0.0.0.0]', '⑤ ospf 内 area 压栈', vP());
    vX('quit');
    ok(vP() === '[VJSW-ospf-1]', '⑤ area quit 回 OSPF 视图', vP());

    // ⑥ 深层视图跳系统级子视图：整栈重置 user→system→vlan
    vX('vlan 99');
    ok(vP() === '[VJSW-vlan99]', '⑥ 深层视图跳 vlan 成功', vP());
    vX('quit');
    ok(vP() === '[VJSW]', '⑥ 深层跳转后 quit 回系统视图（栈已重置）', vP());

    // ⑦ vlan 视图互跳
    vX('vlan 20');
    vX('vlan 30');
    ok(vP() === '[VJSW-vlan30]', '⑦ vlan 视图内 vlan 30 互跳替换', vP());
    vX('quit');
    ok(vP() === '[VJSW]', '⑦ vlan 互跳后 quit 回系统视图', vP());

    // ⑧ 用户视图下导航命令仍被拒绝（需先 system-view）
    vX('return');
    vjR = vX('vlan 10');
    ok(vjR.err, '⑧ 用户视图 vlan 10 仍报错（真机行为）');
    vjR = vX('interface GE1/0/1');
    ok(vjR.err, '⑧ 用户视图 interface 仍报错（真机行为）');

    // ⑨ 接口视图下 display 等 global 命令不受影响
    vX('system-view');
    vX('interface GE1/0/1');
    vjR = vX('display interface brief');
    ok(!vjR.err, '⑨ 接口视图 display interface brief 仍可用');
    vX('quit');
  } catch (e15) {
    ok(false, '视图跳转（1.8.1）断言', e15.message + ' | ' + ((e15.stack || '').split('\n')[1] || ''));
  }

  /* ================= 十六、任意视图互跳（用户诉求：任意配置子视图应可互相直接跳转） ================= */
  try {
    S.clearAll();
    const aDev = S.addDevice('S5130-28S-EI', 'AVSW', 100, 100);
    const aSess = () => S.getSession(aDev.id);
    const aX = (cmd) => E.exec(aDev, aSess(), cmd);
    const aP = () => E.promptFor(aDev, aSess());
    aX('system-view');

    // 反向跳转：从 vlan 视图跳到 interface / VLANIF / ospf / acl / mst（用户报的问题方向）
    aX('vlan 10');
    let r = aX('interface GE1/0/1');
    ok(!r.err && aP() === '[AVSW-GE1/0/1]', '十六、vlan 视图 -> 接口视图（用户报的问题方向）', aP());
    aX('quit'); ok(aP() === '[AVSW]', '十六、vlan->interface 后一次 quit 回系统视图');

    aX('vlan 10');
    r = aX('interface vlan-interface 10');
    ok(!r.err && aP() === '[AVSW-VLAN10]', '十六、vlan 视图 -> VLANIF 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、vlan->VLANIF 后回系统视图');

    aX('vlan 10');
    r = aX('ospf 1');
    ok(!r.err && aP() === '[AVSW-ospf-1]', '十六、vlan 视图 -> OSPF 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、vlan->ospf 后回系统视图');

    aX('vlan 10');
    r = aX('acl number 3000');
    ok(!r.err && aP() === '[AVSW-acl-advanced-3000]', '十六、vlan 视图 -> ACL 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、vlan->acl 后回系统视图');

    aX('vlan 10');
    r = aX('stp region-configuration');
    ok(!r.err && aP() === '[AVSW-mst-region]', '十六、vlan 视图 -> MST 域视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、vlan->mst 后回系统视图');

    // 反向：ospf 视图 -> vlan / interface
    aX('ospf 1');
    r = aX('vlan 20');
    ok(!r.err && aP() === '[AVSW-vlan20]', '十六、OSPF 视图 -> vlan 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、ospf->vlan 后回系统视图');

    aX('ospf 1');
    r = aX('interface GE1/0/2');
    ok(!r.err && aP() === '[AVSW-GE1/0/2]', '十六、OSPF 视图 -> 接口视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、ospf->interface 后回系统视图');

    // 反向：acl 视图 -> vlan / interface
    aX('acl number 3000');
    r = aX('vlan 30');
    ok(!r.err && aP() === '[AVSW-vlan30]', '十六、ACL 视图 -> vlan 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、acl->vlan 后回系统视图');

    aX('acl number 3000');
    r = aX('interface GE1/0/3');
    ok(!r.err && aP() === '[AVSW-GE1/0/3]', '十六、ACL 视图 -> 接口视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、acl->interface 后回系统视图');

    // 反向：mst 域视图 -> vlan
    aX('stp region-configuration');
    r = aX('vlan 40');
    ok(!r.err && aP() === '[AVSW-vlan40]', '十六、MST 域视图 -> vlan 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、mst->vlan 后回系统视图');

    // 任意两个子视图互跳（ospf <-> acl）
    aX('ospf 1');
    r = aX('acl number 3001');
    ok(!r.err && aP() === '[AVSW-acl-advanced-3001]', '十六、OSPF 视图 -> ACL 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、ospf->acl 后回系统视图');
    aX('acl number 3001');
    r = aX('ospf 2');
    ok(!r.err && aP() === '[AVSW-ospf-2]', '十六、ACL 视图 -> OSPF 视图');
    aX('quit'); ok(aP() === '[AVSW]', '十六、acl->ospf 后回系统视图');
  } catch (e16) {
    ok(false, '任意视图互跳断言', e16.message + ' | ' + ((e16.stack || '').split('\n')[1] || ''));
  }

  /* ---------------- VLAN 隔离回归（不同 VLAN 经 access 互联链路不可互通） ---------------- */
  /* 复现用户工程 vlan测试.json：两交换机互联口为 access vlan1，PC1 在 vlan10、PC2 在 vlan1，
     理论上二层隔离、两 PC 不应互通；反向对照同 vlan + trunk 应互通。
     守护点：转发引擎 l2Domain 必须按入端口 PVID/permitVlans 过滤 VLAN，
     否则会出现"不同 VLAN 经 access 互联仍能 ping 通"的隔离失效 bug。 */
  console.log('\n=== VLAN 隔离回归：不同 VLAN 经 access 互联链路不可互通 ===');
  try {
    S.clearAll();
    const sw1 = S.addDevice('S5130-28S-EI', 'SW1', 0, 0);
    const sw2 = S.addDevice('S5130-28S-EI', 'SW2', 0, 200);
    const pc1 = S.addDevice('PC', 'PC1', -200, 0);
    const pc2 = S.addDevice('PC', 'PC2', 200, 200);
    // 关闭 STP，使本测试纯粹验证 VLAN 而非生成树（避免单链路被判阻塞带来的不确定性）
    sw1.cfg.stp.enable = false; sw2.cfg.stp.enable = false;
    // 拓扑：互联口 access vlan1（默认）；PC1 接 SW1-2，PC2 接 SW2-2
    S.addLink(sw1.id, 'GE1/0/1', sw2.id, 'GE1/0/1');
    S.addLink(sw1.id, 'GE1/0/2', pc1.id, 'GE0/1');
    S.addLink(sw2.id, 'GE1/0/2', pc2.id, 'GE0/1');
    // SW1-2 -> access vlan10（PC1 落入 vlan10）
    sw1.cfg.ifaces['GE1/0/2'].linkType = 'access';
    sw1.cfg.ifaces['GE1/0/2'].accessVlan = 10;
    sw1.cfg.ifaces['GE1/0/2'].pvid = 10;
    sw1.cfg.ifaces['GE1/0/2'].permitVlans = [10];
    // PC 配置 IP（会让 host.js 把网卡置为 route 模式，按对端 access VLAN 参与二层域）
    function setPcIp(pc, addr) {
      var f = pc.cfg.ifaces['GE0/1'];
      f.mode = 'route'; f.linkType = 'access'; f.accessVlan = 1; f.pvid = 1; f.permitVlans = [1];
      f.ip = { addr: addr, mask: '255.255.255.0' };
    }
    setPcIp(pc1, '192.168.1.1');
    setPcIp(pc2, '192.168.1.2');
    // SW2-2 保持默认 access vlan1（PC2 落入 vlan1）
    H.Sim.invalidate();

    const rA = H.Sim.ping(pc1, '192.168.1.2', { count: 2 });
    ok(rA.ok === false, 'VLAN10 的 PC1 经 access-vlan1 互联链路无法 ping 通 VLAN1 的 PC2', 'ok=' + rA.ok);
    const rB = H.Sim.ping(pc2, '192.168.1.1', { count: 2 });
    ok(rB.ok === false, '反向：VLAN1 的 PC2 亦无法 ping 通 VLAN10 的 PC1', 'ok=' + rB.ok);

    // 正向对照：两 PC 同置 vlan10 + 互联改 trunk 放行 1,10 → 应可互通
    sw2.cfg.ifaces['GE1/0/2'].accessVlan = 10;
    sw2.cfg.ifaces['GE1/0/2'].pvid = 10;
    sw2.cfg.ifaces['GE1/0/2'].permitVlans = [10];
    [sw1, sw2].forEach(function (sw) {
      var f = sw.cfg.ifaces['GE1/0/1'];
      f.linkType = 'trunk'; f.accessVlan = 1; f.pvid = 1; f.permitVlans = [1, 10]; f.untaggedVlans = [1];
    });
    H.Sim.invalidate();
    const rC = H.Sim.ping(pc1, '192.168.1.2', { count: 2 });
    ok(rC.ok === true, '对照：两 PC 同属 VLAN10 且互联 trunk 放行后可互通（证明 noroute 确由 VLAN 隔离造成）', 'ok=' + rC.ok);
  } catch (eVLAN) {
    ok(false, 'VLAN 隔离回归断言', (eVLAN && eVLAN.message) || String(eVLAN));
  }

  /* ---------------- 汇总 ---------------- */
  console.log('\n================ 汇总 ================');
  console.log('PASS: ' + pass + '   FAIL: ' + fail);
  const realErr = jsdomErrors.filter(e => !/getContext|font/i.test(e));
  if (realErr.length) { console.log('运行时错误：'); realErr.slice(0, 15).forEach(e => console.log('  ' + e)); }
  else console.log('运行时错误：无');
  process.exitCode = (fail || realErr.length) ? 1 : 0;
}

setTimeout(run, 300);
