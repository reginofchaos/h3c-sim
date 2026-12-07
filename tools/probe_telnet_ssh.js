/* 回归：PC 的 telnet/ssh 客户端 + 网络设备 VTY 登录 + VTY ACL 联动 */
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

let pass = 0, fail = 0;
function ok(cond, msg, extra) { if (cond) { pass++; console.log('  PASS ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra ? ' → ' + extra : '')); } }

function main() {
  const H = window.H3C, S = H.State, E = H.Engine;
  const X = (dev, sess, cmd) => E.exec(dev, sess, cmd);

  /* 拓扑：PC1(GE0/1 192.168.1.10) ↔ R1(GE0/0 192.168.1.1) */
  function build() {
    S.clearAll();
    const r1 = S.addDevice('MSR36-20', 'R1', 0, 0);
    const pc = S.addDevice('PC', 'PC1', 300, 0);
    const rs = S.getSession(r1.id), ps = S.getSession(pc.id);
    X(r1, rs, 'system-view');
    X(r1, rs, 'interface GE0/0');
    X(r1, rs, 'ip address 192.168.1.1 255.255.255.0');
    X(r1, rs, 'quit');
    X(r1, rs, 'telnet server enable');
    X(r1, rs, 'ssh server enable');
    X(r1, rs, 'public-key local create rsa');
    X(r1, rs, 'local-user admin class manage');
    X(r1, rs, 'password simple admin123');
    X(r1, rs, 'service-type telnet');
    X(r1, rs, 'service-type ssh');
    X(r1, rs, 'quit');
    X(r1, rs, 'user-interface vty 0 4');
    X(r1, rs, 'authentication-mode scheme');
    X(r1, rs, 'protocol inbound all');
    X(r1, rs, 'quit');
    X(pc, ps, 'set ip 192.168.1.10 255.255.255.0 192.168.1.1');
    S.addLink(pc.id, 'GE0/1', r1.id, 'GE0/0');
    H.Sim.invalidate();
    return { r1, pc, rs, ps };
  }

  console.log('\n=== 服务端命令与状态 ===');
  let t = build();
  ok(t.r1.cfg.telnet.enable === true, 'telnet server enable 生效');
  ok(t.r1.cfg.ssh.enable === true, 'ssh server enable 生效');
  ok(t.r1.cfg.ssh.rsaKey === true, 'public-key local create rsa 生效');
  ok((t.r1.cfg.users[0] || {}).services.indexOf('telnet') >= 0, 'local-user service-type telnet 生效');
  let r = X(t.r1, t.rs, 'display telnet server status');
  ok(/Enable/.test(r.out), 'display telnet server status 显示 Enable');
  r = X(t.r1, t.rs, 'display ssh server status');
  ok(/SSH server: Enable/.test(r.out), 'display ssh server status 显示 Enable');

  console.log('\n=== 基础可达性 ===');
  r = X(t.pc, t.ps, 'ping 192.168.1.1');
  ok(/5 packet\(s\) received, 0\.00%/.test(r.out), 'PC ping 通 R1 管理地址', r.out.split('\n').slice(-3).join(' | '));

  console.log('\n=== telnet scheme 登录 ===');
  r = X(t.pc, t.ps, 'telnet 192.168.1.1');
  ok(/Connected to 192\.168\.1\.1/.test(r.out), 'telnet 输出 Connected', r.out);
  ok(!!t.ps.connect, '建立连接对象');
  ok(t.ps.connect && t.ps.connect.state === 'user', '进入 login 阶段');
  r = X(t.pc, t.ps, 'admin');
  ok(t.ps.connect && t.ps.connect.state === 'pass', '进入 Password 阶段');
  r = X(t.pc, t.ps, 'admin123');
  ok(t.ps.connect && t.ps.connect.state === 'shell', '认证成功进入 shell', r.out);
  ok(H.Engine.promptFor(t.pc, t.ps).indexOf('R1') >= 0, '提示符切换到远端设备', H.Engine.promptFor(t.pc, t.ps));
  r = X(t.pc, t.ps, 'sysname R1-REMOTE');
  ok(t.r1.cfg.hostname === 'R1-REMOTE', '远端配置真实生效（sysname）', t.r1.cfg.hostname);
  ok(H.Engine.promptFor(t.pc, t.ps).indexOf('R1-REMOTE') >= 0, '提示符跟随远端主机名');
  r = X(t.pc, t.ps, 'display current-configuration');
  ok(/R1-REMOTE/.test(r.out), '远端 display current-configuration 反映新配置');
  r = X(t.r1, t.rs, 'display users');
  ok(/PC1/.test(r.out) && /TELNET/.test(r.out), 'display users 反映真实 telnet 会话', r.out);
  r = X(t.pc, t.ps, 'display ssh server session');
  ok(/No SSH session/.test(r.out), 'SSH session 列表为空（当前是 telnet）');
  X(t.pc, t.ps, 'quit');
  ok(!t.ps.connect, 'quit 断开连接');

  console.log('\n=== 认证失败 ===');
  X(t.pc, t.ps, 'telnet 192.168.1.1');
  X(t.pc, t.ps, 'admin');
  r = X(t.pc, t.ps, 'wrongpass');
  ok(/% Authentication failed/.test(r.out), '错误密码提示认证失败', r.out);
  ok(t.ps.connect && t.ps.connect.state === 'user', '失败后回到 login 阶段');
  X(t.pc, t.ps, 'quit');

  console.log('\n=== VTY ACL 拒绝/放行 ===');
  t = build();
  X(t.r1, t.rs, 'acl basic 2000');
  X(t.r1, t.rs, 'rule 10 deny source 192.168.1.10 0');
  X(t.r1, t.rs, 'quit');
  X(t.r1, t.rs, 'user-interface vty 0 4');
  X(t.r1, t.rs, 'acl 2000 inbound');
  X(t.r1, t.rs, 'quit');
  r = X(t.pc, t.ps, 'telnet 192.168.1.1');
  ok(!t.ps.connect, 'ACL deny 后无法建立连接');
  ok(/ACL 2000/.test(r.out), '提示被 ACL 2000 拒绝', r.out);
  r = X(t.r1, t.rs, 'display current-configuration');
  ok(/acl 2000 inbound/.test(r.out), 'display current-configuration 含 VTY ACL');

  X(t.r1, t.rs, 'acl basic 2000');
  X(t.r1, t.rs, 'undo rule 10');
  X(t.r1, t.rs, 'rule 5 permit source 192.168.1.10 0');
  X(t.r1, t.rs, 'quit');
  r = X(t.pc, t.ps, 'telnet 192.168.1.1');
  ok(!!t.ps.connect, 'ACL permit 后建立连接');
  if (t.ps.connect) {
    X(t.pc, t.ps, 'admin');
    r = X(t.pc, t.ps, 'admin123');
    ok(t.ps.connect.state === 'shell', 'permit 后登录成功', r.out);
    X(t.pc, t.ps, 'quit');
  }

  console.log('\n=== password / none 认证模式 ===');
  t = build();
  X(t.r1, t.rs, 'user-interface vty 0 4');
  X(t.r1, t.rs, 'authentication-mode password');
  X(t.r1, t.rs, 'set authentication password simple vtypass');
  X(t.r1, t.rs, 'quit');
  r = X(t.pc, t.ps, 'telnet 192.168.1.1');
  ok(!!t.ps.connect && t.ps.connect.state === 'pass', 'password 模式直接进入 Password 阶段');
  r = X(t.pc, t.ps, 'vtypass');
  ok(t.ps.connect && t.ps.connect.state === 'shell', 'password 模式口令正确登录成功', r.out);
  X(t.pc, t.ps, 'quit');
  t = build();
  X(t.r1, t.rs, 'user-interface vty 0 4');
  X(t.r1, t.rs, 'authentication-mode none');
  X(t.r1, t.rs, 'quit');
  r = X(t.pc, t.ps, 'telnet 192.168.1.1');
  ok(t.ps.connect && t.ps.connect.state === 'shell', 'none 模式免认证直接登录', r.out);
  X(t.pc, t.ps, 'quit');

  console.log('\n=== SSH user@host 语法 ===');
  t = build();
  r = X(t.pc, t.ps, 'ssh admin@192.168.1.1');
  ok(/Connected to 192\.168\.1\.1/.test(r.out), 'ssh user@host 输出 Connected', r.out);
  ok(!!t.ps.connect && t.ps.connect.proto === 'ssh', 'SSH 连接对象 proto=ssh');
  X(t.pc, t.ps, 'admin');
  r = X(t.pc, t.ps, 'admin123');
  ok(t.ps.connect && t.ps.connect.state === 'shell', 'SSH 认证成功', r.out);

  console.log('\n=== 服务端关闭 / 协议限制 ===');
  t = build();
  X(t.r1, t.rs, 'undo telnet server enable');
  r = X(t.pc, t.ps, 'telnet 192.168.1.1');
  ok(/Telnet server is disabled/.test(r.out), '关闭 telnet server 后拒绝连接', r.out);
  X(t.r1, t.rs, 'telnet server enable');
  X(t.r1, t.rs, 'user-interface vty 0 4');
  X(t.r1, t.rs, 'protocol inbound ssh');
  X(t.r1, t.rs, 'quit');
  r = X(t.pc, t.ps, 'telnet 192.168.1.1');
  ok(/does not allow telnet/.test(r.out), 'protocol inbound ssh 拒绝 telnet', r.out);

  console.log('\n结果: ' + pass + ' pass, ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
}
setTimeout(main, 300);
