/* 重写 app.js 中 SCENARIOS 的 steps：每一步 = 说明 + 对应命令 + 验证提示 */
const fs = require('fs');
const P = 'C:/Users/Admin/WorkBuddy/岳科院教学工作/h3c-sim/js/ui/app.js';
const src = fs.readFileSync(P, 'utf8');
const start = src.indexOf('var SCENARIOS = [');
let i = src.indexOf('[', start), depth = 0, quote = null, esc = false, end = -1;
for (; i < src.length; i++) {
  const ch = src[i];
  if (quote) {
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === quote) quote = null;
    continue;
  }
  if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
  if (ch === '[') depth++;
  else if (ch === ']') { depth--; if (depth === 0) { end = i + 1; break; } }
}
const scenarios = new Function('return ' + src.slice(src.indexOf('[', start), end))();

function note(text, verify) { return { text: text, cmds: [], verify: verify || '本步骤为观察或说明，无需在设备终端输入命令。' }; }
function dev(text, device, cmds, verify) { return { text: text, device: device, cmds: cmds, verify: verify || '' }; }
function pc(text, device, cmds, verify) { return { text: text, device: device, cmds: cmds, verify: verify || '' }; }
function sys(device, cmds) {
  const a = cmds.slice();
  if (a.indexOf('system-view') < 0) a.unshift('system-view');
  if (a[a.length - 1] !== 'return') a.push('return');
  return a;
}

const S = [];

/* 0 VLAN 划分与 trunk */
S[0] = [
  note('观察拓扑：SW1 与 SW2 通过 GE1/0/1 互联，PC1 接 SW1 的 GE1/0/2，PC2 接 SW2 的 GE1/0/2。当前所有设备均未配置。'),
  pc('在 PC1 终端配置网卡地址，作为 VLAN 10 中的 192.168.10.10。', 'PC1', ['set ip 192.168.10.10 255.255.255.0'], '执行 ipconfig 核对地址。'),
  pc('在 PC2 终端配置网卡地址，作为 VLAN 10 中的 192.168.10.20。', 'PC2', ['set ip 192.168.10.20 255.255.255.0'], '执行 ipconfig 核对地址。'),
  dev('在 SW1 上创建 VLAN 10，并把接 PC1 的 GE1/0/2 配置为 access 口加入 VLAN 10。', 'SW1', sys('SW1', ['vlan 10', 'port GigabitEthernet1/0/2', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type access', 'port access vlan 10']), '执行 display vlan 查看 VLAN 10 成员。'),
  dev('在 SW1 上把互联口 GE1/0/1 配置为 trunk，并允许所有 VLAN 通过。', 'SW1', sys('SW1', ['interface GigabitEthernet1/0/1', 'port link-type trunk', 'port trunk permit vlan all']), '执行 display interface GigabitEthernet1/0/1 查看 trunk 状态。'),
  dev('在 SW2 上创建 VLAN 10，并把接 PC2 的 GE1/0/2 配置为 access 口加入 VLAN 10。', 'SW2', sys('SW2', ['vlan 10', 'port GigabitEthernet1/0/2', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type access', 'port access vlan 10']), '执行 display vlan 查看 VLAN 10 成员。'),
  dev('在 SW2 上把互联口 GE1/0/1 配置为 trunk，并允许所有 VLAN 通过。', 'SW2', sys('SW2', ['interface GigabitEthernet1/0/1', 'port link-type trunk', 'port trunk permit vlan all']), '执行 display interface GigabitEthernet1/0/1 查看 trunk 状态。'),
  note('进阶操作：在端口视图下可直接执行 interface GE1/0/2 跳到另一个端口；也可用 interface range GE1/0/3 to GE1/0/10 批量配置，提示符变为 [SW1-if-range] 后，port access vlan 10 会一次对多个端口生效。'),
  pc('在 PC1 终端验证与 PC2 的连通性。', 'PC1', ['ping 192.168.10.20'], '应收到 5 个回复，丢包率 0%。'),
  dev('最后在 SW1 上核对 VLAN 成员与 trunk 端口状态。', 'SW1', ['display vlan', 'display interface GigabitEthernet1/0/1'], 'display vlan 中 VLAN 10 应包含 GE1/0/2，trunk 口允许 VLAN 10。'),
  dev('最后在 SW2 上核对 VLAN 成员与 trunk 端口状态。', 'SW2', ['display vlan', 'display interface GigabitEthernet1/0/1'], 'display vlan 中 VLAN 10 应包含 GE1/0/2，trunk 口允许 VLAN 10。')
];

/* 1 STP 环路与端口阻塞 */
S[1] = [
  note('观察拓扑：SW1、SW2、SW3 两两互联形成三角形物理环路，PC1 接 SW2，PC2 接 SW3。'),
  pc('配置 PC1 地址。', 'PC1', ['set ip 192.168.10.10 255.255.255.0']),
  pc('配置 PC2 地址。', 'PC2', ['set ip 192.168.10.20 255.255.255.0']),
  dev('在 SW1 创建 VLAN 10、启用 MSTP、设置优先级 4096，并把两个互联口配成 trunk。', 'SW1', sys('SW1', ['vlan 10', 'quit', 'stp mode mstp', 'stp priority 4096', 'interface GigabitEthernet1/0/1', 'port link-type trunk', 'port trunk permit vlan all', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type trunk', 'port trunk permit vlan all']), 'display stp 应显示 SW1 为根桥。'),
  dev('在 SW2 创建 VLAN 10、启用 MSTP、设置优先级 8192，配置 trunk 互联口与接 PC1 的 access 口。', 'SW2', sys('SW2', ['vlan 10', 'quit', 'stp mode mstp', 'stp priority 8192', 'interface GigabitEthernet1/0/1', 'port link-type trunk', 'port trunk permit vlan all', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type trunk', 'port trunk permit vlan all', 'quit', 'interface GigabitEthernet1/0/3', 'port link-type access', 'port access vlan 10'])),
  dev('在 SW3 创建 VLAN 10、启用 MSTP，配置 trunk 互联口与接 PC2 的 access 口。', 'SW3', sys('SW3', ['vlan 10', 'quit', 'stp mode mstp', 'interface GigabitEthernet1/0/1', 'port link-type trunk', 'port trunk permit vlan all', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type trunk', 'port trunk permit vlan all', 'quit', 'interface GigabitEthernet1/0/3', 'port link-type access', 'port access vlan 10'])),
  dev('在 SW1 上查看 STP 端口角色。', 'SW1', ['display stp brief'], '记录根桥与指定端口。'),
  dev('在 SW2 上查看 STP 端口角色。', 'SW2', ['display stp brief'], '记录根端口与指定端口。'),
  dev('在 SW3 上查看 STP 端口角色，找出阻塞端口。', 'SW3', ['display stp brief'], 'SW3 的 GE1/0/2 应为 ALTE / DISCARDING。'),
  pc('在 PC1 上验证跨交换机通信。', 'PC1', ['ping 192.168.10.20'], '应能 ping 通，流量沿 SW2 → SW1 → SW3 的无环路径转发。'),
  dev('在 SW3 上把 STP 优先级调整为根 primary，观察根桥迁移。', 'SW3', sys('SW3', ['stp root primary']), '再次执行 display stp brief，阻塞端口应发生转移。'),
  dev('在 SW1 上关闭 GE1/0/2，模拟链路故障并观察 STP 收敛。', 'SW1', sys('SW1', ['interface GigabitEthernet1/0/2', 'shutdown']), '再 display stp brief 可看到原阻塞端口转为转发；PC1 仍能 ping 通 PC2。')
];

/* 2 VLAN 跨网段访问（三层交换） */
S[2] = [
  note('观察拓扑：PC1 属 VLAN 10，PC2、PC3 属 VLAN 20，三台 PC 直连三层交换机 CORE。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.10.10 255.255.255.0 192.168.10.1']),
  pc('配置 PC2 地址与网关。', 'PC2', ['set ip 192.168.20.10 255.255.255.0 192.168.20.1']),
  pc('配置 PC3 地址与网关。', 'PC3', ['set ip 192.168.20.20 255.255.255.0 192.168.20.1']),
  dev('在 CORE 创建 VLAN 10，并把 GE1/0/1 加入 VLAN 10 的 access 口。', 'CORE', sys('CORE', ['vlan 10', 'port GigabitEthernet1/0/1', 'quit', 'interface GigabitEthernet1/0/1', 'port link-type access', 'port access vlan 10'])),
  dev('在 CORE 创建 VLAN 20，并把 GE1/0/2、GE1/0/3 加入 VLAN 20 的 access 口。', 'CORE', sys('CORE', ['vlan 20', 'port GigabitEthernet1/0/2', 'port GigabitEthernet1/0/3', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type access', 'port access vlan 20', 'quit', 'interface GigabitEthernet1/0/3', 'port link-type access', 'port access vlan 20'])),
  dev('创建 VLANIF 10 作为 VLAN 10 的网关。', 'CORE', sys('CORE', ['interface Vlan-interface 10', 'ip address 192.168.10.1 255.255.255.0']), 'display ip interface brief 中 Vlan-interface10 应 up。'),
  dev('创建 VLANIF 20 作为 VLAN 20 的网关。', 'CORE', sys('CORE', ['interface Vlan-interface 20', 'ip address 192.168.20.1 255.255.255.0'])),
  pc('在 PC1 上验证跨网段通信并观察首跳。', 'PC1', ['ping 192.168.20.10', 'tracert 192.168.20.10'], '应能 ping 通，tracert 首跳为 192.168.10.1。'),
  pc('在 PC2 上验证同 VLAN 通信。', 'PC2', ['ping 192.168.20.20'], '同 VLAN 二层直达，不经过网关。'),
  dev('最后在 CORE 上核对 VLANIF 状态与 ARP 表项。', 'CORE', ['display ip interface brief', 'display arp'], 'Vlan-interface10 与 Vlan-interface20 应为 up，ARP 表学到两侧 PC 地址。')
];

/* 3 VLAN 跨交换机跨网段访问 */
S[3] = [
  note('观察拓扑：CORE 为三层核心，下挂 ACC1、ACC2；PC1、PC3 属 VLAN 10，PC2 属 VLAN 20。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.10.10 255.255.255.0 192.168.10.1']),
  pc('配置 PC2 地址与网关。', 'PC2', ['set ip 192.168.20.10 255.255.255.0 192.168.20.1']),
  pc('配置 PC3 地址与网关。', 'PC3', ['set ip 192.168.10.20 255.255.255.0 192.168.10.1']),
  dev('在 ACC1 创建 VLAN 10、20，配置接 PC1 的 access 口与上行 trunk。', 'ACC1', sys('ACC1', ['vlan 10', 'quit', 'vlan 20', 'quit', 'interface GigabitEthernet1/0/1', 'port link-type access', 'port access vlan 10', 'quit', 'interface GigabitEthernet1/0/24', 'port link-type trunk', 'port trunk permit vlan all'])),
  dev('在 ACC2 创建 VLAN 10、20，配置接 PC2、PC3 的 access 口与上行 trunk。', 'ACC2', sys('ACC2', ['vlan 10', 'quit', 'vlan 20', 'quit', 'interface GigabitEthernet1/0/1', 'port link-type access', 'port access vlan 20', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type access', 'port access vlan 10', 'quit', 'interface GigabitEthernet1/0/24', 'port link-type trunk', 'port trunk permit vlan all'])),
  dev('在 CORE 上把连接 ACC1、ACC2 的接口配置为 trunk。', 'CORE', sys('CORE', ['interface GigabitEthernet1/0/1', 'port link-type trunk', 'port trunk permit vlan all', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type trunk', 'port trunk permit vlan all'])),
  dev('在 CORE 上创建 VLANIF 10 网关。', 'CORE', sys('CORE', ['interface Vlan-interface 10', 'ip address 192.168.10.1 255.255.255.0'])),
  dev('在 CORE 上创建 VLANIF 20 网关。', 'CORE', sys('CORE', ['interface Vlan-interface 20', 'ip address 192.168.20.1 255.255.255.0'])),
  pc('在 PC1 上验证跨交换机、跨网段通信。', 'PC1', ['ping 192.168.20.10', 'tracert 192.168.20.10'], '应能 ping 通，首跳为 192.168.10.1。'),
  pc('在 PC1 上验证跨交换机、同 VLAN 通信。', 'PC1', ['ping 192.168.10.20', 'tracert 192.168.10.20'], 'tracert 应只有一跳，不经网关。'),
  dev('最后在 CORE 上核对 VLAN 成员、网关状态与 ARP 表项。', 'CORE', ['display vlan brief', 'display ip interface brief', 'display arp'], 'VLAN 10/20 成员正确，VLANIF 10/20 为 up，ARP 表学到对应地址。')
];

/* 4 静态路由 */
S[4] = [
  note('观察拓扑：PC1—R1—R2—PC2，两段局域网通过 R1、R2 互联，需用静态路由打通。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 10.1.1.10 255.255.255.0 10.1.1.1']),
  pc('配置 PC2 地址与网关。', 'PC2', ['set ip 10.2.2.10 255.255.255.0 10.2.2.1']),
  dev('在 R1 上配置 GE0/0 与 GE0/1 接口地址。', 'R1', sys('R1', ['interface GE0/0', 'ip address 10.1.1.1 255.255.255.0', 'quit', 'interface GE0/1', 'ip address 12.1.1.1 255.255.255.0'])),
  dev('在 R2 上配置 GE0/0 与 GE0/1 接口地址。', 'R2', sys('R2', ['interface GE0/0', 'ip address 10.2.2.1 255.255.255.0', 'quit', 'interface GE0/1', 'ip address 12.1.1.2 255.255.255.0'])),
  dev('在 R1 上配置到 10.2.2.0/24 的静态路由，下一跳 12.1.1.2。', 'R1', sys('R1', ['ip route-static 10.2.2.0 24 12.1.1.2']), 'display ip routing-table 应出现 Static 条目。'),
  dev('在 R2 上配置到 10.1.1.0/24 的静态路由，下一跳 12.1.1.1。', 'R2', sys('R2', ['ip route-static 10.1.1.0 24 12.1.1.1'])),
  dev('在 R1 上核对静态路由条目。', 'R1', ['display ip routing-table'], '应存在到 10.2.2.0/24、下一跳 12.1.1.2 的 Static 路由。'),
  dev('在 R2 上核对静态路由条目。', 'R2', ['display ip routing-table'], '应存在到 10.1.1.0/24、下一跳 12.1.1.1 的 Static 路由。'),
  pc('在 PC1 上 ping 10.2.2.10 验证端到端连通。', 'PC1', ['ping 10.2.2.10'], '应能 ping 通。')
];

/* 5 OSPF */
S[5] = [
  note('观察拓扑：R1、R2、R3 组成三角形 OSPF 网络，PC1 接在 R1 的 GE0/0。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1']),
  dev('在 R1 上配置三个接口地址，并启用 OSPF 进程 1、router-id 1.1.1.1，宣告三条直连网段。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0', 'quit', 'interface GE0/1', 'ip address 10.0.12.1 255.255.255.0', 'quit', 'interface GE0/2', 'ip address 10.0.13.1 255.255.255.0', 'quit', 'ospf 1', 'router-id 1.1.1.1', 'area 0', 'network 192.168.1.0 0.0.0.255', 'network 10.0.12.0 0.0.0.255', 'network 10.0.13.0 0.0.0.255'])),
  dev('在 R2 上配置接口地址，并启用 OSPF 进程 1、router-id 2.2.2.2，宣告直连网段。', 'R2', sys('R2', ['interface GE0/1', 'ip address 10.0.12.2 255.255.255.0', 'quit', 'interface GE0/2', 'ip address 10.0.23.2 255.255.255.0', 'quit', 'ospf 1', 'router-id 2.2.2.2', 'area 0', 'network 10.0.12.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255'])),
  dev('在 R3 上配置接口地址，并启用 OSPF 进程 1、router-id 3.3.3.3，宣告直连网段。', 'R3', sys('R3', ['interface GE0/1', 'ip address 10.0.13.3 255.255.255.0', 'quit', 'interface GE0/2', 'ip address 10.0.23.3 255.255.255.0', 'quit', 'ospf 1', 'router-id 3.3.3.3', 'area 0', 'network 10.0.13.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255'])),
  dev('在 R1 上查看 OSPF 邻居状态。', 'R1', ['display ospf peer'], '与 R2、R3 均建立 Full 邻接。'),
  dev('在 R1 上查看 OSPF 路由表。', 'R1', ['display ip routing-table'], '应出现 OSPF 学习到的 10.0.23.0/24 等远端网段路由。'),
  pc('在 PC1 上 ping R2、R3 的非直连接口地址，验证 OSPF 路由可达。', 'PC1', ['ping 10.0.23.2', 'ping 10.0.23.3'], '应能 ping 通。')
];

/* 6 RSTP */
S[6] = [
  note('观察拓扑：CORE 与 ACC 之间有两条上联链路，形成物理环路，需要用 RSTP 阻塞其中一条。'),
  pc('配置 PC1 地址。', 'PC1', ['set ip 172.16.0.10 255.255.255.0']),
  pc('配置 PC2 地址。', 'PC2', ['set ip 172.16.0.20 255.255.255.0']),
  dev('在 CORE 上启用 RSTP，并指定为根桥。', 'CORE', sys('CORE', ['stp mode rstp', 'stp root primary']), 'display stp brief 中 CORE 端口应为指定端口。'),
  dev('在 ACC 上启用 RSTP。', 'ACC', sys('ACC', ['stp mode rstp'])),
  dev('在 CORE 上查看 RSTP 端口角色。', 'CORE', ['display stp brief'], '两个上联口均为指定端口。'),
  dev('在 ACC 上查看 RSTP 端口角色，找出阻塞端口。', 'ACC', ['display stp brief'], '两个上联口中一个应为 ALTE / DISCARDING。'),
  note('在拓扑图中找到橙色指示灯的阻塞端口，确认它与 display stp brief 的结果一致。'),
  pc('先验证正常状态下 PC1 与 PC2 可通信。', 'PC1', ['ping 172.16.0.20'], '应能 ping 通。'),
  dev('在 CORE 上关闭主用上联口 GE1/0/1，模拟链路故障并观察备份链路切换。', 'CORE', sys('CORE', ['interface GigabitEthernet1/0/1', 'shutdown']), '再次 display stp brief，原阻塞口应转为转发；PC1 仍能 ping 通 PC2。')
];

/* 7 WAN PPP/HDLC */
S[7] = [
  note('观察拓扑：R1 与 R2 通过 Serial1/0 互联，两侧各接一台 PC；需配置 PPP + CHAP 与静态路由。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 10.1.1.10 255.255.255.0 10.1.1.1']),
  pc('配置 PC2 地址与网关。', 'PC2', ['set ip 10.2.2.10 255.255.255.0 10.2.2.1']),
  dev('在 R1 上创建对端用户 R2，配置 Serial1/0 为 PPP + CHAP、互联地址、局域网接口与静态路由。', 'R1', sys('R1', ['local-user R2 class manage', 'password simple h3c', 'quit', 'interface Serial1/0', 'link-protocol ppp', 'ppp authentication-mode chap', 'ppp chap user R1', 'ppp chap password h3c', 'ip address 12.1.1.1 255.255.255.252', 'quit', 'interface GE0/0', 'ip address 10.1.1.1 255.255.255.0', 'quit', 'ip route-static 10.2.2.0 24 12.1.1.2'])),
  dev('在 R2 上创建对端用户 R1，配置 Serial1/0 为 PPP + CHAP、互联地址、局域网接口与静态路由。', 'R2', sys('R2', ['local-user R1 class manage', 'password simple h3c', 'quit', 'interface Serial1/0', 'link-protocol ppp', 'ppp authentication-mode chap', 'ppp chap user R2', 'ppp chap password h3c', 'ip address 12.1.1.2 255.255.255.252', 'quit', 'interface GE0/0', 'ip address 10.2.2.1 255.255.255.0', 'quit', 'ip route-static 10.1.1.0 24 12.1.1.1'])),
  dev('在 R1 上检查 Serial1/0 链路协议状态。', 'R1', ['display interface Serial1/0'], 'Line protocol state 应为 UP。'),
  dev('在 R2 上检查 Serial1/0 链路协议状态。', 'R2', ['display interface Serial1/0'], 'Line protocol state 应为 UP。'),
  pc('在 PC1 上 ping 10.2.2.10 验证跨广域网通信。', 'PC1', ['ping 10.2.2.10'], '应能 ping 通。')
];

/* 8 NAT */
S[8] = [
  note('观察拓扑：PC1 在私网 192.168.1.0/24，经 R1 访问外网 PC2（200.2.2.10），R2 不应知道私网路由。'),
  pc('配置内网 PC1 地址与网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1']),
  pc('配置外网 PC2 地址与网关。', 'PC2', ['set ip 200.2.2.10 255.255.255.0 200.2.2.1']),
  dev('在 R1 上创建基本 ACL 2000，允许源 192.168.1.0/24。', 'R1', sys('R1', ['acl basic 2000', 'rule permit source 192.168.1.0 0.0.0.255'])),
  dev('在 R1 上配置内网口、外网口地址，在外网口应用 Easy-IP NAT，并指静态路由到外网。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0', 'quit', 'interface GE0/1', 'ip address 200.1.1.1 255.255.255.252', 'nat outbound 2000', 'quit', 'ip route-static 200.2.2.0 24 200.1.1.2'])),
  dev('在 R2 上配置外网接口地址，不要配置到私网的回程路由。', 'R2', sys('R2', ['interface GE0/1', 'ip address 200.1.1.2 255.255.255.252', 'quit', 'interface GE0/0', 'ip address 200.2.2.1 255.255.255.0'])),
  pc('在 PC1 上 ping 200.2.2.10，验证经 NAT 访问外网。', 'PC1', ['ping 200.2.2.10'], '应能 ping 通；R2 上无 192.168.1.0/24 路由也能回包到 200.1.1.1。'),
  dev('在 R1 上查看 NAT 会话表。', 'R1', ['display nat session'], '应看到 192.168.1.10 被转换为 200.1.1.1 的会话表项。')
];

/* 9 IS-IS + Route-Policy */
S[9] = [
  note('观察拓扑：R1、R2 通过 GE0/1 互联，各自下挂 PC；通过 IS-IS 与 Route-Policy 控制静态路由引入。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1']),
  pc('配置 PC2 地址与网关。', 'PC2', ['set ip 192.168.2.10 255.255.255.0 192.168.2.1']),
  dev('在 R1 上配置 GE0/0、GE0/1 地址并在接口启用 IS-IS 进程 1。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0', 'isis enable 1', 'quit', 'interface GE0/1', 'ip address 12.1.1.1 255.255.255.252', 'isis enable 1'])),
  dev('在 R2 上配置 GE0/0、GE0/1 地址并在接口启用 IS-IS 进程 1。', 'R2', sys('R2', ['interface GE0/0', 'ip address 192.168.2.1 255.255.255.0', 'isis enable 1', 'quit', 'interface GE0/1', 'ip address 12.1.1.2 255.255.255.252', 'isis enable 1'])),
  dev('在 R1 上创建 IS-IS 进程，配置 is-level 与 NET，并准备引入静态路由。', 'R1', sys('R1', ['isis 1', 'is-level level-1-2', 'network-entity 49.0001.0000.0000.0001.00', 'import-route static route-policy RP1'])),
  dev('在 R2 上创建 IS-IS 进程。', 'R2', sys('R2', ['isis 1', 'is-level level-1-2', 'network-entity 49.0001.0000.0000.0002.00'])),
  dev('在 R1 上创建两条静态路由模拟外部网络。', 'R1', sys('R1', ['ip route-static 172.16.1.0 24 12.1.1.2', 'ip route-static 172.16.2.0 24 12.1.1.2'])),
  dev('在 R1 上创建前缀列表 LOOP 与 Route-Policy RP1：node 10 拒绝 172.16.1.0/24，node 20 允许其余并 apply cost 20。', 'R1', sys('R1', ['ip ip-prefix LOOP index 10 permit 172.16.1.0 24', 'route-policy RP1 deny node 10', 'if-match ip-prefix LOOP', 'quit', 'route-policy RP1 permit node 20', 'apply cost 20'])),
  dev('在 R1 上核对 IS-IS 邻接、路由与策略。', 'R1', ['display isis peer', 'display ip routing-table', 'display route-policy'], '邻接应建立，RP1 中 node 10 deny、node 20 permit。'),
  dev('在 R2 上核对 IS-IS 邻接与收到的路由。', 'R2', ['display isis peer', 'display ip routing-table'], '路由表中不应出现 172.16.1.0/24，但应出现 172.16.2.0/24。')
];

/* 10 VRRP */
S[10] = [
  note('观察拓扑：PC1 通过 SW 接入 R1、R2 的双网关，R1 与 R2 还直连；通过 VRRP 提供虚拟网关 192.168.1.254。'),
  pc('配置 PC1 地址，网关指向虚拟 IP。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.254']),
  dev('在 R1 的 GE0/0 配置实地址与 VRRP，优先级 120；GE0/1 配置互联地址。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0', 'vrrp vrid 1 virtual-ip 192.168.1.254', 'vrrp vrid 1 priority 120', 'quit', 'interface GE0/1', 'ip address 12.1.1.1 255.255.255.252']), 'display vrrp 中 R1 应为 Master。'),
  dev('在 R2 的 GE0/0 配置实地址与 VRRP，优先级 100；GE0/1 配置互联地址。', 'R2', sys('R2', ['interface GE0/0', 'ip address 192.168.1.2 255.255.255.0', 'vrrp vrid 1 virtual-ip 192.168.1.254', 'vrrp vrid 1 priority 100', 'quit', 'interface GE0/1', 'ip address 12.1.1.2 255.255.255.252'])),
  dev('在 R1 上查看 VRRP 状态。', 'R1', ['display vrrp'], 'R1 应为 Master。'),
  dev('在 R2 上查看 VRRP 状态。', 'R2', ['display vrrp'], 'R2 应为 Backup。'),
  pc('在 PC1 上 ping 192.168.1.254，验证虚拟网关可达。', 'PC1', ['ping 192.168.1.254'], '应能 ping 通。'),
  dev('在 R1 上关闭 GE0/0 模拟主设备故障，观察 R2 接管虚拟网关。', 'R1', sys('R1', ['interface GE0/0', 'shutdown']), '再次 display vrrp，R2 应成为 Master；PC1 仍能 ping 通 192.168.1.254。')
];

/* 11 IPv6 双栈 */
S[11] = [
  note('观察拓扑：PC1—R1—R2—PC2；同时配置 IPv4 与 IPv6 并互指静态路由，验证双栈端到端转发。'),
  pc('配置 PC1 的 IPv4 与 IPv6 地址及网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1', 'set ipv6 2001:db8:1::10/64 2001:db8:1::1']),
  pc('配置 PC2 的 IPv4 与 IPv6 地址及网关。', 'PC2', ['set ip 192.168.2.20 255.255.255.0 192.168.2.1', 'set ipv6 2001:db8:2::20/64 2001:db8:2::1']),
  dev('在 R1 上启用 IPv6，配置 GE0/0、GE0/1 的 IPv4/IPv6 地址，并配置 IPv4/IPv6 静态路由。', 'R1', sys('R1', ['ipv6', 'interface GE0/0', 'ip address 192.168.1.1 255.255.255.0', 'ipv6 address 2001:db8:1::1/64', 'quit', 'interface GE0/1', 'ip address 10.0.12.1 255.255.255.0', 'ipv6 address 2001:db8:12::1/64', 'quit', 'ip route-static 192.168.2.0 24 10.0.12.2', 'ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2'])),
  dev('在 R2 上启用 IPv6，配置 GE0/1、GE0/0 的 IPv4/IPv6 地址，并配置 IPv4/IPv6 静态路由。', 'R2', sys('R2', ['ipv6', 'interface GE0/1', 'ip address 10.0.12.2 255.255.255.0', 'ipv6 address 2001:db8:12::2/64', 'quit', 'interface GE0/0', 'ip address 192.168.2.1 255.255.255.0', 'ipv6 address 2001:db8:2::1/64', 'quit', 'ip route-static 192.168.1.0 24 10.0.12.1', 'ipv6 route-static 2001:db8:1:: 64 2001:db8:12::1'])),
  dev('在 R1 上查看 IPv6 路由表。', 'R1', ['display ipv6 routing-table'], '应出现到 2001:db8:2::/64 的 Static 路由。'),
  dev('在 R2 上查看 IPv6 路由表。', 'R2', ['display ipv6 routing-table'], '应出现到 2001:db8:1::/64 的 Static 路由。'),
  pc('在 PC1 上分别验证 IPv4 与 IPv6 连通性。', 'PC1', ['ping 192.168.2.20', 'ping6 2001:db8:2::20'], '两者都应 ping 通。')
];

/* 12 Telnet */
S[12] = [
  note('观察拓扑：PC1 直连 R1 的 GE0/0；先在 R1 上开启 Telnet 服务并配置 VTY 认证，再从 PC1 登录。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1']),
  dev('在 R1 的 GE0/0 配置管理地址。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0'])),
  dev('在 R1 上开启 telnet server，并配置 VTY 0 4 使用 password 认证、仅允许 telnet 接入。', 'R1', sys('R1', ['telnet server enable', 'user-interface vty 0 4', 'authentication-mode password', 'set authentication password simple 123456', 'protocol inbound telnet']), 'display current-configuration 中应能看到 VTY 配置。'),
  pc('在 PC1 上先验证到 R1 管理地址可达。', 'PC1', ['ping 192.168.1.1'], '应能 ping 通。'),
  pc('在 PC1 终端发起 Telnet 登录：先执行 telnet 192.168.1.1，出现 Password 提示后输入 123456。', 'PC1', ['telnet 192.168.1.1', '123456'], '应进入 <R1> 远端命令行。'),
  pc('在远端会话中执行 display users 查看登录会话，再执行 quit 断开连接。', 'PC1', ['display users', 'quit'], 'display users 显示来自 192.168.1.10 的 VTY 会话；quit 后回到 PC1>。')
];

/* 13 SSH */
S[13] = [
  note('观察拓扑：PC1 直连 R1 的 GE0/0；先在 R1 上生成 RSA 密钥并开启 SSH 服务，再从 PC1 安全登录。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1']),
  dev('在 R1 的 GE0/0 配置管理地址。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0'])),
  dev('在 R1 上创建 RSA 本地密钥对并开启 ssh server。', 'R1', sys('R1', ['public-key local create rsa', 'ssh server enable']), 'display ssh server status 应显示服务已开启。'),
  dev('在 R1 上配置 VTY 0 4 使用 password 认证、仅允许 ssh 接入。', 'R1', sys('R1', ['user-interface vty 0 4', 'authentication-mode password', 'set authentication password simple 123456', 'protocol inbound ssh'])),
  pc('在 PC1 上执行 ssh admin@192.168.1.1，出现 Password 提示后输入 123456。', 'PC1', ['ssh admin@192.168.1.1', '123456'], '应进入 <R1> 远端命令行。'),
  pc('在远端会话中执行 display ssh server session 查看 SSH 会话，再执行 quit 断开连接。', 'PC1', ['display ssh server session', 'quit'], '应显示来自 192.168.1.10 的 SSH 会话；quit 后回到 PC1>。')
];

/* 14 基本 ACL */
S[14] = [
  note('观察拓扑：PC1（192.168.1.10）与 PC2（192.168.2.20）分别接 R1 的两个接口；用基本 ACL 只允许 PC1 登录 R1。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1']),
  pc('配置 PC2 地址与网关。', 'PC2', ['set ip 192.168.2.20 255.255.255.0 192.168.2.1']),
  dev('在 R1 上配置 GE0/0、GE0/1 的地址。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0', 'quit', 'interface GE0/1', 'ip address 192.168.2.1 255.255.255.0'])),
  dev('在 R1 上开启 telnet server，并配置 VTY password 认证。', 'R1', sys('R1', ['telnet server enable', 'user-interface vty 0 4', 'authentication-mode password', 'set authentication password simple 123456', 'protocol inbound telnet'])),
  dev('在 R1 上创建基本 ACL 2000：精确允许 192.168.1.10，拒绝其他所有源地址。', 'R1', sys('R1', ['acl basic 2000', 'rule 5 permit source 192.168.1.10 0', 'rule 10 deny source any']), 'display acl 2000 应显示两条规则。'),
  dev('在 R1 的 VTY 视图下把 ACL 2000 应用到 inbound 方向，实现登录白名单。', 'R1', sys('R1', ['user-interface vty 0 4', 'acl 2000 inbound']), 'VTY 登录采用白名单：只有命中 permit 的源地址可登录。'),
  pc('在 PC1 上 telnet 192.168.1.1 并输入密码 123456，验证允许登录。', 'PC1', ['telnet 192.168.1.1', '123456'], '应进入 <R1>；随后 quit 断开。'),
  pc('在 PC2 上 telnet 192.168.1.1，观察被 ACL 拒绝，无法进入认证阶段。', 'PC2', ['telnet 192.168.1.1'], '连接应被拒绝。'),
  dev('在 R1 上撤销 VTY 的 ACL 引用，再测试 PC2 可正常登录。', 'R1', sys('R1', ['user-interface vty 0 4', 'undo acl 2000 inbound']), 'PC2 再次 telnet 并输入 123456 应能登录。')
];

/* 15 高级 ACL */
S[15] = [
  note('观察拓扑：PC1（192.168.1.10）与 PC2（192.168.2.20）分别接 R1 的 GE0/0、GE0/1；用高级 ACL 精确限制 PC1 对 R1 的 Telnet 服务。'),
  pc('配置 PC1 地址与网关。', 'PC1', ['set ip 192.168.1.10 255.255.255.0 192.168.1.1']),
  pc('配置 PC2 地址与网关。', 'PC2', ['set ip 192.168.2.20 255.255.255.0 192.168.2.1']),
  dev('在 R1 上配置 GE0/0、GE0/1 地址，开启 telnet server 并配置 VTY password 认证。', 'R1', sys('R1', ['interface GE0/0', 'ip address 192.168.1.1 255.255.255.0', 'quit', 'interface GE0/1', 'ip address 192.168.2.1 255.255.255.0', 'quit', 'telnet server enable', 'user-interface vty 0 4', 'authentication-mode password', 'set authentication password simple 123456', 'protocol inbound telnet'])),
  dev('在 R1 上创建高级 ACL 3000：拒绝 PC1 到 192.168.1.1 的 TCP 23 端口，允许其他 IP 报文。', 'R1', sys('R1', ['acl advanced 3000', 'rule 5 deny tcp source 192.168.1.10 0 destination 192.168.1.1 0 destination-port eq 23', 'rule 10 permit ip']), 'display acl 3000 应显示两条规则。'),
  dev('在 R1 的 GE0/0 入方向应用 packet-filter 3000。', 'R1', sys('R1', ['interface GE0/0', 'packet-filter 3000 inbound']), '只有从 PC1 侧进入 GE0/0 的 TCP 23 流量被丢弃。'),
  pc('在 PC1 上验证：ping 192.168.1.1 应成功，telnet 192.168.1.1 应被拒绝。', 'PC1', ['ping 192.168.1.1', 'telnet 192.168.1.1'], 'ping 通但 telnet 被 ACL 拒绝。'),
  pc('在 PC2 上 telnet 192.168.1.1 并输入密码 123456，验证其他源地址不受影响。', 'PC2', ['telnet 192.168.1.1', '123456'], '应能登录；随后 quit 断开。'),
  dev('在 R1 的 GE0/0 上撤销 packet-filter，再测试 PC1 可正常 telnet 登录。', 'R1', sys('R1', ['interface GE0/0', 'undo packet-filter 3000 inbound']), 'PC1 再次 telnet 并输入 123456 应能登录。')
];

if (S.length !== scenarios.length) throw new Error('steps count mismatch: ' + S.length);
scenarios.forEach((s, idx) => { s.steps = S[idx]; });
const arr = JSON.stringify(scenarios, null, 2);
const out = src.slice(0, src.indexOf('[', start)) + arr + src.slice(end);
fs.writeFileSync(P, out, 'utf8');
console.log('rewritten', scenarios.length, 'scenarios');
