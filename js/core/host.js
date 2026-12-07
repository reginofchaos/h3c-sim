/* H3C 网络仿真实验室 - 非网络设备（PC / 服务器）主机终端
   提供与 Comware 不同的主机风格 CLI：ipconfig / ping / tracert / set ip / arp / route
   以及 telnet / ssh 远程登录客户端（可登录本仿真中的网络设备） */
(function (H) {
  'use strict';
  var U = H.U, S = H.State;

  function isHost(d) { return d && (d.type === 'pc' || d.type === 'server'); }
  function ifaceOf(d) { return d.ports[0] ? d.cfg.ifaces[d.ports[0].name] : null; }
  function ipOf(d) { var f = ifaceOf(d); return f && f.ip ? f.ip : null; }
  function ipAddr(d) { var ip = ipOf(d); return ip ? ip.addr : null; }

  var HELP_TEXT = [
    '可用命令：',
    '  ipconfig [/all]     查看本机 IP 配置（含 MAC 与 IPv6）',
    '  ping <IP/主机>      测试网络连通性（-t 持续 ping，Ctrl+C 停止；-n 次数）',
    '  tracert <IP/主机>   跟踪路由路径',
    '  ping6 <IPv6>        测试 IPv6 网络连通性',
    '  tracert6 <IPv6>     跟踪 IPv6 路由路径',
    '  telnet <IP/主机> [端口]    Telnet 远程登录网络设备（默认端口 23）',
    '  ssh <用户@IP/主机> [端口]  SSH 远程登录网络设备（默认端口 22）',
    '  ssh <IP/主机>              以当前用户发起 SSH 登录',
    '  quit / logout       断开当前 telnet/ssh 连接',
    '  set ip <IP> <掩码> [网关]     配置网卡 IPv4 与默认网关',
    '  set ipv6 <IPv6/前缀> [网关]    配置网卡 IPv6 与默认网关',
    '  arp -a              查看 ARP 表',
    '  route               查看路由表',
    '  hostname            查看主机名',
    '  cls / clear         清屏',
    '  help                显示本帮助'
  ].join('\n');

  /* 配置网卡 IP（同时置为三层路由口，使仿真转发可正常工作） */
  function applyIp(d, addr, mask, gw) {
    var p = d.ports[0]; if (!p) return false;
    var f = d.cfg.ifaces[p.name]; if (!f) return false;
    f.ip = { addr: addr, mask: mask };
    f.mode = 'route';
    f.adminUp = true;
    d.cfg.defaultRoute = (gw && U.isIp(gw)) ? gw : null;
    return true;
  }

  /* 配置网卡 IPv6 地址（同时置为三层路由口） */
  function applyIpv6(d, addrToken, gw) {
    var p = d.ports[0]; if (!p) return false;
    var f = d.cfg.ifaces[p.name]; if (!f) return false;
    var sp = U.ipv6Split(addrToken);
    if (!sp) return false;
    f.ipv6 = f.ipv6 || [];
    if (!f.ipv6.some(function (x) { return x.addr === sp.addr && x.prefix === sp.prefix; })) f.ipv6.push(sp);
    f.mode = 'route';
    f.adminUp = true;
    d.cfg.ipv6 = true;   // 与设备侧 `ipv6 address` 保持一致：全局 IPv6 已启用
    d.cfg.ipv6DefaultRoute = (gw && U.isIpv6(gw)) ? (U.ipv6NetOf(gw, 128) || gw) : null;
    return true;
  }

  function banner(dev) {
    return [
      'PC 主机终端模拟器 · ' + dev.model,
      '输入 help 查看可用命令；ipconfig 查看网卡配置；ping 测试连通性。',
      ''
    ];
  }

  function ipconfig(dev, all) {
    var p = dev.ports[0];
    var f = p ? dev.cfg.ifaces[p.name] : null;
    var ip = f && f.ip ? f.ip : null;
    var lines = [];
    lines.push('Windows IP 配置 - ' + dev.name);
    lines.push('');
    lines.push('以太网适配器 ' + (p ? p.name : 'Ethernet') + ':');
    lines.push('   连接特定的 DNS 后缀 . . . . . . . :');
    lines.push('   本地链接 IPv6 地址 . . . . . . . . : fe80::' + U.hex(4));
    if (ip) {
      lines.push('   IPv4 地址 . . . . . . . . . . . . : ' + ip.addr);
      lines.push('   子网掩码  . . . . . . . . . . . . : ' + U.lenMask(U.maskLen(ip.mask)));
      if (dev.cfg.defaultRoute) lines.push('   默认网关 . . . . . . . . . . . : ' + dev.cfg.defaultRoute);
    } else {
      lines.push('   自动配置 IPv4 地址  . . . . . . . : 169.254.' + U.rnd(255) + '.' + U.rnd(255));
      lines.push('   子网掩码  . . . . . . . . . . . . : 255.255.0.0');
    }
    var v6 = (f && f.ipv6) ? f.ipv6 : [];
    if (v6.length) {
      v6.forEach(function (a, i) {
        lines.push('   IPv6 地址 ' + (i === 0 ? ' . ' : ' ') + ' . . . . . . . . . . : ' + U.ipv6Compress(a.addr) + '/' + a.prefix);
      });
      if (dev.cfg.ipv6DefaultRoute) lines.push('   默认网关 IPv6 . . . . . . . . . : ' + U.ipv6Compress(dev.cfg.ipv6DefaultRoute));
    }
    // 用 Sim.bridgeMac 而非 U.genMac(dev.id)：与转发实际使用的 MAC（MAC 表 / ARP 表）保持一致
    if (all) lines.push('   物理地址 . . . . . . . . . . . : ' + U.macFmt(H.Sim.bridgeMac(dev)));
    return lines.join('\n');
  }

  function arpTable(dev) {
    var keys = Object.keys(dev.rt.arp || {});
    if (!keys.length) return '未找到 ARP 条目（请先 ping 一次目标）。';
    var out = '接口: ' + (dev.ports[0] ? dev.ports[0].name : '') + '  ---  0x2  Internet 地址        物理地址              类型\n';
    keys.forEach(function (k) {
      var a = dev.rt.arp[k];
      out += '                  ' + U.padR(k, 16) + ' ' + U.macFmt(a.mac || '') + '   动态\n';
    });
    return out;
  }

  function routeTable(dev) {
    var routes = H.Sim.computeRoutes(dev);
    if (!routes.length) return '活动路由表为空。';
    var out = '活动路由表:\n  网络目标            网络掩码            网关                接口\n';
    routes.forEach(function (r) {
      out += '  ' + U.padR(r.dest, 20) + U.padR(U.lenMask(r.mask), 20) +
        U.padR(r.nexthop || '0.0.0.0', 20) + U.padR(r.oif || '', 14) + '\n';
    });
    return out;
  }

  /* ============ Telnet / SSH 远程登录客户端 ============
     连接状态保存在 PC 会话的 sess.connect 上：
       { proto, targetId, targetIp, srcIp, dstPort, state:'user'|'pass'|'shell'|'authed',
         user, remote: <目标设备的独立会话>, auth: 'scheme'|'password'|'none', tries }
     PC 侧敲 telnet/ssh 后：先做网络可达性（含 ACL）检查，再走设备 VTY 认证，
     认证通过后把后续输入透明转发到目标设备的独立 CLI 会话。 */
  function resolveRemote(spec) {
    // 返回 { dev, ip } —— 支持 IP 或设备名（hostname/name）
    if (!spec) return null;
    if (U.isIp(spec)) {
      var own = H.Sim.findOwner(spec);
      return own ? { dev: own.dev, ip: spec } : null;
    }
    var d = S.getDeviceByName(spec);
    if (!d) return null;
    var ip = H.Sim.srcIpOf(d);
    return ip ? { dev: d, ip: ip } : null;
  }

  function freshRemoteSession() {
    return {
      stack: [{ view: 'user', arg: null }],
      history: [], histIdx: -1, buffer: [], input: '', mode: 'cli', started: true
    };
  }

  /* 建立连接前的准入检查：可达性 + 接口 ACL + 设备服务开关 + VTY ACL。
     返回 { ok:true, dev, ip } 或 { ok:false, out } */
  function precheck(dev, spec, proto, port) {
    var tgt = resolveRemote(spec);
    if (!tgt) return { ok: false, out: 'Could not resolve host: ' + spec + '\n' };
    var rd = tgt.dev;
    var src = ipAddr(dev);
    var banner = 'Trying ' + tgt.ip + ' ' + port + '...\n';
    if (!src) return { ok: false, out: banner + 'The source address does not exist.\n' };
    // 服务端开关
    if (proto === 'telnet') {
      if (!rd.cfg.telnet || !rd.cfg.telnet.enable)
        return { ok: false, out: banner + 'Connection refused: Telnet server is disabled on ' + (rd.cfg.hostname || rd.name) + '.\n' };
    } else {
      if (!rd.cfg.ssh || !rd.cfg.ssh.enable)
        return { ok: false, out: banner + 'Connection refused: SSH server is disabled on ' + (rd.cfg.hostname || rd.name) + '.\n' };
    }
    // 仅网络设备有 VTY
    if (isHost(rd)) return { ok: false, out: banner + 'Connection refused: no VTY service on host.\n' };
    // VTY 允许的协议
    var vp = (rd.cfg.vty && rd.cfg.vty.protocol) || 'all';
    if (vp !== 'all' && vp !== proto)
      return { ok: false, out: banner + 'Connection refused: protocol inbound ' + vp + ' does not allow ' + proto + '.\n' };
    // 去程 + 回程可达（含接口 packet-filter ACL，proto=tcp 带端口）
    var f1 = H.Sim.forwardPath(dev, src, tgt.ip, { proto: 'tcp', dstPort: port });
    if (!f1.ok) return { ok: false, out: banner + 'Connection timed out. (' + (f1.reason || 'unreachable') + ')\n' };
    var f2 = H.Sim.forwardPath(rd, tgt.ip, src, { proto: 'tcp', srcPort: port });
    if (!f2.ok) return { ok: false, out: banner + 'Connection timed out. No response from remote. (' + (f2.reason || 'unreachable') + ')\n' };
    // VTY 登录 ACL（白名单模型：无匹配即拒绝）
    var av = H.Sim.vtyAclCheck(rd, { srcIp: src, dstIp: tgt.ip, proto: 'tcp', dstPort: port });
    if (av.action === 'deny')
      return { ok: false, out: banner + 'Connection refused by ACL ' + av.acl + '.\n' };
    return { ok: true, dev: rd, ip: tgt.ip, banner: banner };
  }

  function startRemote(dev, sess, proto, spec, port) {
    if (sess.connect) return { out: 'Already connected. Enter quit to disconnect first.\n' };
    var pr = precheck(dev, spec, proto, port);
    if (!pr.ok) return { out: pr.out };
    var rd = pr.dev, vty = rd.cfg.vty || {};
    var auth = vty.auth || 'scheme';
    var conn = {
      proto: proto, targetId: rd.id, targetIp: pr.ip, srcIp: ipAddr(dev), dstPort: port,
      state: 'user', user: '', tries: 0, auth: auth, remote: freshRemoteSession(),
      hostname: rd.cfg.hostname || rd.name
    };
    sess.connect = conn;
    var lines = pr.banner +
      'Connected to ' + pr.ip + '.\n' +
      'Press CTRL+K to abort\n\n' +
      (proto === 'ssh' ? '******************************************************************************\n' +
        '* Copyright (c) 2004-2026 New H3C Technologies Co., Ltd. All rights reserved.  *\n' +
        '******************************************************************************\n\n' : '');
    if (auth === 'none') {
      conn.state = 'shell';
      lines += 'Login authentication successful.\n\n';
      lines += H.Engine.bannerFor(rd).join('\n') + '\n';
    } else if (auth === 'password') {
      conn.state = 'pass';
      lines += 'Password:';
    } else {
      conn.state = 'user';
      lines += 'login:';
    }
    return { out: lines };
  }

  /* 校验登录凭据：scheme 查 local-user（含 service-type），password 比对 VTY 密码 */
  function authOk(conn, user, password) {
    var rd = S.getDevice(conn.targetId);
    if (!rd) return false;
    if (conn.auth === 'password') return !!password && password === (rd.cfg.vty && rd.cfg.vty.password);
    if (conn.auth === 'none') return true;
    var u = (rd.cfg.users || []).filter(function (x) { return x.name === user; })[0];
    if (!u || u.password == null) return false;
    if (u.password !== password) return false;
    // service-type 必须包含当前协议（老数据 services 为空时放行）
    var svc = conn.proto === 'ssh' ? 'ssh' : 'telnet';
    if (u.services && u.services.length && u.services.indexOf(svc) < 0) return false;
    return true;
  }

  function finishAuth(sess, conn, dev) {
    var rd = S.getDevice(conn.targetId);
    conn.state = 'shell';
    var tail = '\nLogin authentication successful.\n\n';
    if (rd) tail += H.Engine.bannerFor(rd).join('\n') + '\n';
    return { out: tail };
  }

  /* 已连接状态下的输入分发：认证阶段处理凭据，shell 阶段透传到远端设备会话 */
  function connectedExec(dev, sess, line, cmd) {
    var conn = sess.connect;
    var rd = S.getDevice(conn.targetId);
    if (!rd) { sess.connect = null; return { out: 'Connection closed by remote host.\n' }; }
    // shell 态下 quit/logout/exit：真机在用户视图退出即断开连接，在深层视图则回上一级
    if (conn.state === 'shell' && (cmd === 'quit' || cmd === 'logout' || cmd === 'exit')) {
      var top = H.Engine.curView(conn.remote);
      if (cmd === 'logout' || !top || top.view === 'user') {
        sess.connect = null;
        return { out: '\nConnection closed by foreign host.\n' };
      }
    }
    if (conn.state === 'user') {
      conn.user = line;
      conn.state = 'pass';
      return { out: 'Password:' };
    }
    if (conn.state === 'pass') {
      if (authOk(conn, conn.user, line)) return finishAuth(sess, conn, dev);
      conn.tries++;
      if (conn.tries >= 3) { sess.connect = null; return { out: '\nToo many authentication failures.\nConnection closed by foreign host.\n' }; }
      conn.user = '';
      conn.state = 'user';
      return { out: '\n% Authentication failed.\nlogin: ' };
    }
    // shell：透传到目标设备独立会话；quit/return 等视图导航在远端会话内生效
    var r = H.Engine.exec(rd, conn.remote, line);
    if (r && (r.enter || r.exit || r.toUser || r.toSystem)) H.Sim.invalidate();
    return r;
  }

  function exec(dev, sess, line) {
    line = String(line || '').replace(/^\s+/, '').replace(/\s+$/, '');
    if (!line) return { out: '' };
    var tokens = line.split(/\s+/);
    var cmd = tokens[0].toLowerCase();

    // 已建立 telnet/ssh 连接：所有输入交给连接处理器
    if (sess && sess.connect) return connectedExec(dev, sess, line, cmd);

    if (cmd === '?' || cmd === 'help') return { out: HELP_TEXT };
    if (cmd === 'cls' || cmd === 'clear') { sess.buffer = []; return { out: '' }; }
    if (cmd === 'hostname') return { out: dev.name };

    if (cmd === 'ipconfig') return { out: ipconfig(dev, tokens[1] === '/all') };
    if (cmd === 'arp') return { out: arpTable(dev) };
    if (cmd === 'route') return { out: routeTable(dev) };

    if (cmd === 'ping' || cmd === 'tracert' || cmd === 'traceroute') {
      if (!tokens[1]) return { out: '用法: ' + cmd + ' <IP地址或主机名>', err: true };
      var fn = cmd === 'ping' ? H.Sim.ping : H.Sim.tracert;

      // 解析选项：-t 持续 ping（Ctrl+C 停止）；-n <次数> 指定次数
      var tFlag = false, nCount = null, target = null;
      for (var i = 1; i < tokens.length; i++) {
        var tk = tokens[i];
        if (tk === '-t' || tk === '-T') { tFlag = true; continue; }
        if (tk === '-n' || tk === '-N') { nCount = parseInt(tokens[i + 1], 10); i++; continue; }
        if (tk.charAt(0) === '-') continue;               // 其余选项忽略
        if (target === null) target = tk;
      }
      if (target === null) return { out: '用法: ' + cmd + ' [-t] [-n 次数] <IP地址或主机名>', err: true };

      // 持续 ping：只返回头部，探测行由终端后台任务每 1 秒补一行（Ctrl+C 停止）
      if (cmd === 'ping' && tFlag) {
        var seq = 0;
        var job = {
          label: 'ping -t ' + target,
          interval: 1000,
          target: target,
          tick: function () {
            seq++;
            var r = H.Sim.pingOnce(dev, target, { seq: seq });
            job.dstIp = r.dstIp;
            return r;                       // { ok, line, time }
          },
          stopText: function (j) {
            return H.Sim.pingStats(j.dstIp || target, j.sent, j.recv, j.times) + '\nControl-C';
          }
        };
        return { out: 'Ping ' + target + ': 56 data bytes, press CTRL_C to break', job: job };
      }

      var opts = (nCount && nCount > 0) ? { count: nCount } : {};
      var r = fn(dev, target, opts);
      return { out: (typeof r.out === 'string') ? r.out : r.out.join('\n') };
    }
    if (cmd === 'ping6' || cmd === 'tracert6' || cmd === 'traceroute6') {
      if (!tokens[1]) return { out: '用法: ' + cmd + ' <IPv6地址或主机名>', err: true };
      var fn6 = cmd === 'ping6' ? H.Sim.ping6 : H.Sim.tracert6;
      var r6 = fn6(dev, tokens[1], {});
      return { out: (typeof r6.out === 'string') ? r6.out : r6.out.join('\n') };
    }

    if (cmd === 'telnet' || cmd === 'ssh') {
      var proto = (cmd === 'telnet') ? 'telnet' : 'ssh';
      var port = (proto === 'ssh') ? 22 : 23;
      var spec = tokens[1];
      if (!spec) return { out: '用法: ' + cmd + ' <' + (proto === 'ssh' ? '用户@' : '') + 'IP或主机名> [端口]', err: true };
      if (tokens[2] && /^\d+$/.test(tokens[2])) port = parseInt(tokens[2], 10);
      // ssh user@host / ssh host
      if (proto === 'ssh' && spec.indexOf('@') > 0) spec = spec.slice(spec.indexOf('@') + 1);
      return startRemote(dev, sess, proto, spec, port);
    }

    if (cmd === 'set') {
      if (tokens[1] === 'ipv6') {
        var a6 = tokens[2], gw6 = tokens[3] || '';
        if (!a6 || !U.ipv6Split(a6)) return { out: '用法: set ipv6 <IPv6地址/前缀> [默认网关]', err: true };
        if (gw6 && !U.isIpv6(gw6)) return { out: '错误的 IPv6 网关: ' + gw6, err: true };
        if (!applyIpv6(dev, a6, gw6)) return { out: '配置失败：' + a6, err: true };
        H.Sim.invalidate();
        H.State.emit('change');
        var sp6 = U.ipv6Split(a6);
        return { out: '已配置 ' + U.ipv6Compress(sp6.addr) + '/' + sp6.prefix + (gw6 ? ('，网关 ' + gw6) : '') };
      }
      if (tokens[1] !== 'ip') return { out: '用法: set ip <IP地址> <子网掩码> [默认网关]', err: true };
      var addr = tokens[2], mask = tokens[3], gw = tokens[4] || '';
      if (!U.isIp(addr) || U.maskLen(mask) == null)
        return { out: '用法: set ip <IP地址> <子网掩码> [默认网关]', err: true };
      applyIp(dev, addr, mask, gw);
      H.Sim.invalidate();
      H.State.emit('change');
      return { out: '已配置 ' + addr + '/' + U.maskLen(mask) + (gw ? ('，网关 ' + gw) : '') };
    }

    return { out: "'" + tokens[0] + "' 不是内部或外部命令，也不是可运行的程序。\n可用命令请输入 help 查看。", err: true };
  }

  function complete(dev, sess, line) {
    // 已登录远端：用目标设备的命令补全
    if (sess && sess.connect && sess.connect.state === 'shell') {
      var rd = S.getDevice(sess.connect.targetId);
      if (rd) return H.Engine.complete(rd, sess.connect.remote, line);
    }
    var toks = line.split(/\s+/);
    var last = toks[toks.length - 1] || '';
    var cmds = ['ipconfig', 'ping', 'ping6', 'tracert', 'tracert6', 'telnet', 'ssh', 'arp', 'route', 'set', 'hostname', 'cls', 'clear', 'quit', 'logout', 'help'];
    var arr = cmds.filter(function (c) { return c.indexOf(last.toLowerCase()) === 0; });
    arr.sort();
    if (arr.length === 1) return { type: 'single', value: arr[0] };
    if (arr.length > 1) return { type: 'list', list: arr };
    return { type: 'none' };
  }

  function help(dev, sess, line) {
    if (sess && sess.connect && sess.connect.state === 'shell') {
      var rd = S.getDevice(sess.connect.targetId);
      if (rd) return H.Engine.help(rd, sess.connect.remote, line);
    }
    return HELP_TEXT;
  }
  function promptFor(dev, sess) {
    // 连接态提示符：认证阶段显示 login:/Password:，登录成功后显示远端设备提示符
    if (sess && sess.connect) {
      var conn = sess.connect;
      if (conn.state === 'user') return 'login: ';
      if (conn.state === 'pass') return 'Password: ';
      var rd = S.getDevice(conn.targetId);
      if (rd) return H.Engine.promptFor(rd, conn.remote);
      return conn.hostname + '>';
    }
    return dev.name + '>';
  }

  H.Host = {
    isHost: isHost,
    exec: exec,
    complete: complete,
    help: help,
    promptFor: promptFor,
    banner: banner,
    applyIp: applyIp
  };
})(window.H3C);
