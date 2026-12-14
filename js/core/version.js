/*
 * version.js — H3C 网络仿真实验室 运行时版本数据源（ES5）
 * 由「关于」面板读取，作为单一真相源；与 version.json / CHANGELOG.md 保持一致。
 * 每次更新代码后，请同步更新 H.ABOUT.version / updated / changelog，并推动 GitHub 同步。
 */
(function (H) {
  'use strict';
  H.ABOUT = {
    appName: 'H3C 网络仿真实验室',
    subtitle: '',
    author: '烧坏的内存条',
    contact: 'zyztonorrow@qq.com',
    github: 'https://github.com/reginofchaos/h3c-sim',
    version: '1.9.11',
    updated: '2026-12-15',
    license: '教学用途 · 自由用于课堂实验',
    // 按日汇总的版本跨度；index 0 为最新版本
    changelog: [
      {
        version: '1.9.11',
        date: '2026-12-15',
        title: '统一最小字号 12px，实验命令改用等宽 Console 字体',
        changes: [
          'css/style.css 中所有小于 12px 的 font-size 统一提升到 12px，共 43 处；大于或等于 12px 的字号保持不变',
          'app.js 场景菜单头部内联 font-size:11px 同步提升到 12px',
          '实验说明 .scn-cmds 配置命令块改用 Consolas / Cascadia Mono / Courier New 等宽 Console 字体',
          '回归：verify.js 475/0、probe_new_scenarios.js 136/0、probe_acl_ui.js 24/0 均通过'
        ]
      },
      {
        version: '1.9.10',
        date: '2026-12-15',
        title: '实验步骤与配置命令逐条对应，移除执行按钮与进度',
        changes: [
          '移除实验说明区的执行按钮、配置进度、命令日志等交互控件；说明区改为纯步骤文档',
          '全部 16 个场景重新细化、排序步骤：每一步包含操作说明、目标设备、具体命令块与验证提示',
          '学员在设备终端手动输入命令并逐项验证；loadScenario 仍保持设备未预配置',
          '回归探针扩展为 136 项，验证每个场景步骤块数量、命令块、验证提示与无执行按钮'
        ]
      },
      {
        version: '1.9.9',
        date: '2026-12-14',
        title: '全部实验改为未预配置、按步骤引导配置',
        changes: [
          'loadScenario 不再自动执行 spec.config；加载场景后只创建设备与链路，所有设备保持未配置状态',
          '实验说明区新增配置命令清单，按原场景 config 顺序逐条展示设备名与命令，并提供执行下一步、单步执行、重置实验和进度提示',
          '全部 16 个实验场景统一生效；配置命令仍是完成实验的参考步骤，但不再由系统提前下发',
          '回归探针扩展为 104 项，验证 16 个场景默认未预配置、说明含步骤按钮且逐步执行后配置生效'
        ]
      },
      {
        version: '1.9.8',
        date: '2026-12-08',
        title: '新增 Telnet / SSH / 基本 ACL / 高级 ACL 四个实验场景',
        changes: [
          '实验场景菜单新增 4 个内置场景，索引 12-15，原有 12 个场景索引保持不变',
          'Telnet 场景演示 telnet server、VTY password 认证与 PC 远程登录；SSH 场景演示 RSA 密钥、SSH 服务与 ssh user@host 登录',
          '基本 ACL 场景演示按源地址限制 VTY 登录的白名单模型；高级 ACL 场景演示按源/目的地址与 TCP 23 端口进行接口 packet-filter 过滤',
          '新增 tools/probe_new_scenarios.js，覆盖场景加载、说明完整性、登录认证与 ACL 生效/撤销行为'
        ]
      },
      {
        version: '1.9.7',
        date: '2026-12-08',
        title: "PC 端 telnet / ssh 客户端 + 网络设备 VTY 登录与 ACL 联动",
        changes: [
          "PC 主机终端新增 telnet/ssh 远程登录客户端：先做双向可达性与接口 ACL 检查，再走目标设备 VTY 认证（scheme/password/none），认证通过后把后续输入透明转发到目标设备的独立 CLI 会话，提示符与 Tab/? 补全同步切换为远端设备",
          "登录流程贴近真机：Trying/Connected 横幅、login:/Password: 阶段提示，密码错误 3 次断开；quit/logout 在用户视图断开、深层视图回上一级；PC 的 history 与补全覆盖新增命令",
          "VTY 登录 ACL 真正生效：新增 Sim.vtyAclCheck()，VTY 下 acl num inbound 绑定基本 ACL 后按白名单模型校验登录源 IP（命中 permit 才放行，deny 或无匹配拒绝），与接口 packet-filter 的默认 permit 语义区分",
          "修复 ACL 源地址匹配失效：sim.js 的 aclCheck() 旧代码用 if (r.src) 包住源匹配分支，但 parseRule 解析到的是 srcAddr/srcWild，导致 basic ACL 的 source 条件形同虚设；改为直接判 srcAddr，packet-filter 与 VTY ACL 的源过滤均恢复",
          "修复 VTY ACL 命令歧义：sec.js 与 acl.js 各注册了一条 acl 编号 inbound，导致命令报 Ambiguous；移除 sec.js 重复定义，保留 acl.js 带 vty 视图判断的版本并补 undo",
          "网络设备 telnet/ssh 命令核对：新增 service-type（多服务空格分隔，旧写法兼容保留）、display ssh server session；display users 改为展示真实会话；display current-configuration 导出 service-type",
          "新增回归探针 tools/probe_telnet_ssh.js（34 项断言）；verify.js 维持 475 项全通过，其余探针均通过"
        ]
      },
      {
        version: '1.9.6',
        date: '2026-12-07',
        title: "ACL 全面核对与修复：display this / display acl 规则完整显示，undo acl 删除生效，终端独立字号缩放",
        changes: [
          "修复 ACL 视图下 display this 只显示 rule 编号与动作、丢失匹配条件的问题：此前 rule 段硬编码为 rule id action，source/destination/端口/time-range 等全部丢失。抽取统一 rule 行格式化函数 aclRuleLine()，display current-configuration、display this、display acl 三处共用，输出与真机一致",
          "修复 undo acl basic 2000 / undo acl advanced 3000 / undo acl 2000 / undo acl number 2000 一律报 Unrecognized command 的问题：根因是引擎会先剥离 undo 前缀再匹配命令，原先注册的 pat:'undo acl <int>' 永远无法命中；现改为给各 acl 类型 编号 创建命令补 undoFn，并新增隐藏 acl <int> 承载简写 undo acl 2000，四种写法均可删除",
          "删除 ACL 时同步清理引用：新增 detachAcl()，删除 ACL 一并清空接口 packet-filter / traffic-filter 与 VTY 登录限制上对该 ACL 的 aclIn/aclOut 引用，避免留下指向不存在 ACL 的悬空配置",
          "全面核对 ACL 相关功能：创建（basic/advanced/mac/number/name）、rule 配置与撤销、step/description、packet-filter/traffic-filter 接口应用及撤销、按名称应用、VTY 登录限制、display acl all / display acl 编号 / display packet-filter，统一 rule 行渲染并补齐 MAC ACL / user ACL 的类型标题",
          "终端区域新增独立字体缩放按钮：在终端标题栏增加 A- / 当前字号 / A+ / 重置，仅调整 #terminal 内的 CSS 变量 --term-fs（范围 9-24px，默认 12.5px，步长 1px），localStorage 持久化；不改动 body / stage 的 zoom，不缩放整页，拓扑与面板等其他区域完全不受影响，解决放大内容必须缩放整页导致显示不全的问题",
          "新增回归探针 tools/probe_acl_ui.js（24 项断言）：覆盖 display this / display acl 的 rule 完整匹配条件、advanced ACL 类型标题、四种 undo acl 写法、删除时接口引用清理、字体按钮放大/缩小/重置与上下限、--term-fs 不污染 body 与页面 zoom",
          "回归测试 verify.js 维持 475 项断言全通过；probe_ifrange.js 44 项、probe_stpdisp.js 18 项、probe_stpenable.js 19 项、VLAN 隔离与 native-VLAN 探针均通过"
        ]
      },
      {
        version: '1.9.5',
        date: '2026-09-21',
        title: "补齐 Comware V7 两层 STP 开关：stp global enable（全局）与 stp enable（端口）",
        changes: [
          "新增 V7 标准全局命令 stp global enable（系统视图），对应关闭命令 undo stp global enable——此前模拟器只有 V5 兼容写法的 stp enable，学生按教材敲 undo stp global enable 会报 Unrecognized command",
          "明确两层开关语义：整机关生成树用 undo stp global enable，只让某端口不参与 STP 用接口视图下的 undo stp enable；系统视图的 stp enable（V5 兼容写法）保留，帮助文案已标注 V7 建议改用 stp global enable",
          "修复全局关闭后仍生成端口状态的引擎缺陷：computeStp() 第 5 步补边界端口时未检查设备全局开关，导致 undo stp global enable 之后仍为该机所有端口补出 DESI/forwarding 状态，与「全局关闭则整机不参与 STP」的真机行为不符",
          "核对并通过的既有行为：出厂默认全局 STP 开启（与真机 factory default 一致）、端口级关闭不影响全局、display stp 与 display stp brief 在全局关闭时均显示 Protocol Status disabled、端口级关闭的端口不参与 STP 计算",
          "新增回归探针 tools/probe_stpenable.js（19 项断言）：覆盖出厂默认值、undo 与重开 stp global enable、接口视图 undo stp enable 的两层独立性、系统视图 V5 兼容写法、端口级关闭后不参与计算",
          "回归测试 verify.js 维持 475 项断言全通过，display stp 逐端口探针 probe_stpdisp.js 18 项同样全通过"
        ]
      },
      {
        version: '1.9.4',
        date: '2026-09-21',
        title: "display stp 修复：端口段由硬编码假端口改为逐端口真实状态",
        changes: [
          "修复 display stp 只显示一个端口的严重显示缺陷：端口段此前是写死的静态文本，永远只输出一段，且端口名写成 Port 加设备端口总数再拼上固定字符串 GigabitEthernet1/0/1（28 口交换机上必然显示为 Port28(GigabitEthernet1/0/1)），与真实端口完全不符",
          "端口段改为遍历 stpState() 逐端口输出真实状态：每个参与 STP 的端口各一段，标题为 Port短号(接口全名)[状态]，角色显示为 CIST Root Port / CIST Designated Port / CIST Alternate Port，状态为 FORWARDING / DISCARDING，与真机对齐",
          "端口块内补齐真机字段：Port Priority（读 stpPriority）、Port Cost(Legacy)（Config=auto 或手工值 与 Active=按介质计算的开销，GE 为 4、XGE 为 2）、Desg. Bridge/Port（指定桥 ID 与端口 ID）、Port Edged（Config 与 Active 双状态）、Protection Type（BPDU / ROOT / None）",
          "生成树计算补充指定桥信息：computeStp() 的每个端口条目新增 desg 字段（根端口记上游设备、指定端口与阻塞端口记该链路的指定设备、边界端口记自身），供 display stp 输出真实的 Desg. Bridge",
          "修正未连接端口的显示：物理 down、没有链路的端口不再出现在 display stp 与 display stp brief 中（真机只显示 UP 端口），此前这些端口会被误报成 Designated Port / FORWARDING",
          "新增回归探针 tools/probe_stpdisp.js：三角形环路（4096 / 8192 / 默认优先级）下验证根桥 3 口全为指定端口、SW3 有根端口与阻塞端口且指定桥指向 4096 或 8192、不再出现错误的 Port28 标签、未连接端口不显示",
          "回归测试 verify.js 维持 475 项断言全通过"
        ]
      },
      {
        version: '1.9.3',
        date: '2026-09-15',
        title: "转发引擎修复：不对称 trunk↔access 链路 native-VLAN 错划导致跨 VLAN 假通",
        changes: [
          "修复用户反馈的 VLAN 隔离缺陷：一侧端口为 trunk（native vlan 默认 1）、对端为 access（属于另一 vlan）的不对称互联链路，此前引擎报错「两端 PC 能互通」。真实 H3C 上请求方向 trunk 带标发出、access 按 PVID 收下看似可达，但回程 access 发不标帧被对端 trunk 按 native vlan 错划，回包到不了，ping 实际不通。引擎 walkToTarget() 这条独立的二层中继 BFS 此前未建模 native-VLAN 接管，导致回程穿透错判为可达",
          "新增方向感知的 native-VLAN 检查 linkCarriesVlan()：l2Domain() 与 walkToTarget() 两条路径统一调用——当本端以不标方式发出某 vlan 帧、而对端 trunk/hybrid 的 native vlan 与之不同时，该链路不可中继（与真实交换机一致）",
          "验证：tools/probe_vlan2.js 复现该拓扑，修复前 PC1↔PC2 假通、修复后两向均不通（与真机一致），对照（两端 native vlan 均对齐为 10）仍互通",
          "回归测试 verify.js 维持 475 项断言全通过，既有「PC → 接入交换机 → 三层核心」两级组网转发（1.7.9 特性）未受影响"
        ]
      },
      {
        version: '1.9.2',
        date: '2026-09-15',
        title: "发版缓存根治：index.html 资源引用加 ?v=版本号 强制回源",
        changes: [
          "根治「更新后浏览器/CDN 仍缓存旧 JS、导致新旧版本混用」的问题：index.html 内全部 22 个 script 引用与 1 个 link 引用统一追加 ?v=1.9.2 查询参数，每次发版 URL 变化、浏览器/CDN 强制回源，彻底避免 1.9.1 出现的「更新日志已新版、命令行为仍是旧版」缓存混杂现象",
          "本次本身无命令/引擎逻辑改动；1.9.1 已支持任意配置子视图互相直接跳转（含 vlan ↔ interface / ospf / acl 等），所遇报错系旧 JS 缓存所致，强制回源后普通刷新即可生效",
          "回归测试 verify.js 维持 472 项断言全通过（新增 24 项任意视图互跳断言）"
        ]
      },
      {
        version: '1.9.1',
        date: '2026-09-15',
        title: "视图跳转修复：任意配置视图可直达 vlan/ospf/acl 等子视图",
        changes: [
          "修复接口视图下输入 vlan 10 报 Unrecognized command 的问题：视图导航命令（vlan / interface / ospf / rip / bgp / isis / acl / local-user / user-interface / line / dhcp server ip-pool / stp region-configuration / qos policy / traffic classifier / traffic behavior 等共 36 条）现在可在任意配置视图下直接执行，与真机 Comware 行为一致",
          "视图栈语义对齐真机：从非系统视图（接口 / VLAN / 深层子视图）跳转系统级子视图时，整个视图栈重置为 用户→系统→新视图，一次 quit 即回到系统视图；OSPF 区域等父子嵌套视图仍保持压栈语义",
          "引擎新增 nav（导航命令）标记：导航命令在用户视图以外的任何视图可用；用户视图下导航命令仍被拒绝（需先 system-view），与真机一致",
          "回归测试 verify.js 达 448 项断言全通过（新增 22 项视图跳转断言）"
        ]
      },
      {
        version: '1.9.0',
        date: '2026-09-15',
        title: "接口视图可直切 + interface range 批量配置",
        changes: [
          "接口视图之间可以直接跳转：在 GE1/0/1 端口视图下直接敲 interface GE1/0/2 就能切到 GE1/0/2，VLAN 接口、聚合口、LoopBack 同理，不必先 quit 回系统视图。切换采用替换栈顶而非继续压栈，因此仍然只需一次 quit 即可回到系统视图",
          "新增 interface range 批量配置（含缩写 int range / int ran）：进入后提示符变为 [设备名-if-range]，后续配置对范围内所有端口同时生效",
          "range 支持多种真机写法：GE1/0/1 to GE1/0/10（区间）、g1/0/1,g1/0/5（离散端口逗号分隔）、GigabitEthernet 1/0/1 to GigabitEthernet 1/0/10（全名带空格）",
          "range 视图同样支持视图直切：端口视图内可直接 int range ... 切到批量模式，批量模式下也可直接 int GE1/0/9 切回单端口",
          "批量能力在命令引擎层实现：为范围内每个端口临时构造接口视图上下文并重放命令，因此几十条既有接口级命令（port link-type / port access vlan / port trunk permit vlan / shutdown / undo ...）无需逐个改造即可批量生效",
          "新增 undo port link-type（不带参数，恢复缺省链路类型）；port trunk permit vlan 支持真机的空格分隔写法（10 20）",
          "回归测试 verify.js 达 426 项断言全通过（新增 32 项接口视图直切与 range 批量配置断言）"
        ]
      },
      {
        version: '1.8.0',
        date: '2026-09-15',
        title: "新增「STP 环路与端口阻塞实验」（三台交换机三角形环路）",
        changes: [
          "实验场景库新增第 12 个场景「STP 环路与端口阻塞实验」，排在「VLAN 划分与 trunk 实验」之后（现索引 1）：SW1 / SW2 / SW3 三台交换机两两互联形成三角形物理环路，交换机互联口为 trunk、PC 接入口为 access 加入 VLAN 10",
          "完整的端口角色教学：优先级最小的 SW1（stp priority 4096）成为根桥，SW3 连接 SW2 的 GE1/0/2 被判为 ALTE / DISCARDING（橙色指示灯），SW1 两口为指定端口、SW2 与 SW3 各有一个根端口",
          "两个可动手验证的现象：① 在 SW3 上执行 stp root primary，根桥与阻塞端口会一起迁移到另一条链路；② shutdown 主用链路后，原本阻塞的端口自动转为转发，PC1 与 PC2 仍然互通",
          "修复 undo stp priority 未真正恢复优先级：此前只把 cfg.stp.priority 改回 32768，漏了 instances[0].priority，而 bridgeId() 读的是后者 —— 执行 undo 后设备仍会被当成根桥",
          "命令引擎增强：undo 命令现在允许省略尾部的变量参数（真机上 `undo stp priority`、`undo ospf cost` 这类写法不带参数也能识别）。仅在严格匹配全部失败时才走这条兜底路径，不影响既有命令与歧义判定",
          "回归测试 verify.js 达 394 项断言全通过（新增 21 项 STP 环路与端口阻塞断言），场景索引已随新场景同步"
        ]
      },
      {
        version: '1.7.9',
        date: '2026-09-15',
        title: "新增「VLAN 跨交换机跨网段访问实验」（核心三层 + 接入二层）",
        changes: [
          "实验场景库新增第 11 个场景「VLAN 跨交换机跨网段访问实验」：三层核心 CORE 下挂 ACC1、ACC2 两台二层接入交换机，CORE↔ACC 之间用 trunk 承载 VLAN 10/20，网关统一放在 CORE 的 Vlan-interface 上——还原园区网「核心三层 + 接入二层」的典型两级组网",
          "场景顺序调整：「VLAN 跨网段访问（三层交换）实验」前移到「VLAN 划分与 trunk 实验」之后，新场景紧随其后，形成 trunk → 三层交换网关 → 跨交换机三层转发的递进教学链路；后续场景索引顺延（verify.js 已同步）",
          "转发引擎修复：三层路径现在可以穿越纯二层交换机。此前 resolveNextHop 只认「直连邻居」，PC→接入交换机→三层核心 这种组网会把下一跳停在无 IP 的接入交换机上并报 no route；新增 walkToTarget() 沿二层域找到网关的真正所有者",
          "生成树修复：computeStp() 的 Dijkstra 把根端口记成了上游设备的端口名（prevPort[v] = up，本应为 vp），导致核心交换机连接两台接入交换机的 trunk 口之一被误判为 ALTE/discarding，上行链路被无故阻塞",
          "新增实验对照组：PC1(VLAN10/ACC1) ping PC3(VLAN10/ACC2) 走二层 trunk 直达、tracert 只有一跳且不出现网关，与 PC1 ping PC2(VLAN20/ACC2) 的「首跳网关 + 第二跳目的」形成对比",
          "回归测试 verify.js 达 373 项断言全通过（新增 16 项跨交换机跨网段断言，含 trunk 口不被 STP 误阻塞、同 VLAN 跨交换机不经网关、改回 access 后应不通）"
        ]
      },
      {
        version: '1.7.8',
        date: '2026-09-14',
        title: '新增「VLAN 跨网段访问（三层交换）实验」场景',
        changes: [
          '实验场景库新增第 10 个场景「VLAN 跨网段访问（三层交换）实验」：三层交换机 CORE 通过 Vlan-interface10/20 担任两个 VLAN 的网关，演示不同 VLAN（不同网段）之间如何互访',
          '拓扑为 CORE(S5560X 三层交换) + PC1(VLAN10) + PC2/PC3(VLAN20)，其中 PC2 与 PC3 同属 VLAN 20 作为对照组，可直观对比「同 VLAN 二层直达」与「跨 VLAN 经网关转发」的差异',
          '实验说明含目标/步骤/预期结果三段：步骤引导创建 Vlan-interface 网关地址、把 PC 网关指向 VLANIF，并用 ping / tracert / display arp 验证流量确实先交给网关（tracert 首跳为网关 192.168.10.1）',
          '回归测试 verify.js 达 357 项断言全通过（新增 17 项跨 VLAN 转发断言，含删除 VLANIF 网关地址后应不通、恢复后应重新互通）'
        ]
      },
      {
        version: '1.7.7',
        date: '2026-09-12',
        title: '选中高亮增强 + 设备库悬浮窗补充简介与使用场景',
        changes: [
          '选中设备的高亮更明显：选中态描边加粗至 3.5px、填充提亮并叠加青色发光（drop-shadow），在深色画布上更易辨认（此前仅 2.5px 细描边，几乎看不出）',
          '设备库（左侧调色板）悬浮详情补充内容：在原有类型/型号/规格基础上，新增「设备简介」与「常用使用场景」两段，帮助学生快速了解每台设备的定位与典型实验用法',
          '回归测试 verify.js 达 340 项断言全通过（新增 2 项设备库悬浮窗简介/场景断言）'
        ]
      },
      {
        version: '1.7.6',
        date: '2026-09-11',
        title: '悬浮交互增强：PC 显示 MAC / 点击空白取消连线 / 设备库悬浮详情',
        changes: [
          'PC / 服务器悬浮窗口（鼠标移到设备上）新增显示本机 MAC 地址，与面板、转发实际使用的 MAC 同源（Sim.bridgeMac）',
          '端口连线时点击画布空白区域即可取消本次连线（清除跟随虚线与提示横幅），与 Esc 取消行为一致，避免误点后连线状态卡住',
          '设备库（左侧调色板）新增鼠标悬浮详情：移到任一设备项上显示该设备的类型、型号、详细介绍与端口规格，便于学生认设备',
          '回归测试 verify.js 达 338 项断言全通过'
        ]
      },
      {
        version: '1.7.5',
        date: '2026-09-11',
        title: 'PC 状态面板显示 MAC 地址（与转发实际 MAC 一致）',
        changes: [
          '选中 PC / 服务器后，右侧「终端配置」面板新增「MAC 地址」一行，无需敲命令即可查看本机 MAC',
          '统一 MAC 来源为 Sim.bridgeMac：面板、ipconfig /all 与转发实际使用（交换机 MAC 表、ARP 表）的 MAC 现在完全一致（此前 ipconfig 用 genMac(id)、转发用 genMac(id+name)，两者对不上）',
          'ipconfig /all 的物理地址改为 xxxx-xxxx-xxxx 横杠格式，符合 Windows 显示习惯',
          '回归测试 verify.js 达 332 项断言全通过'
        ]
      },
      {
        version: '1.7.4',
        date: '2026-09-11',
        title: '补齐 display vlan brief，并修正 MAC/ARP 表学习',
        changes: [
          '新增 display vlan brief（可缩写为 dis vlan bri）：以 VLAN ID / 名称 / 成员端口三列简要列出全部 VLAN，此前该常用命令在仿真器中缺失',
          '修正 MAC 地址表学习：源 MAC 改记在帧的【入端口】（此前错记到出端口），并补全回程方向的目的 MAC，现在交换机能学全通信双方的 MAC 且端口归属正确',
          '修正 ARP 表：纯二层交换机不再产生 ARP 表项（ARP 属三层功能）；仅路由器、PC 及配置了三层接口（如 VLANIF）的交换机才维护 ARP 表',
          '修复三层交换机 VLANIF 恒为 down 的问题：内部接口名 VLAN<n> 未被识别成三层 VLAN 口，导致网关不通、无法演示三层转发与 ARP',
          '回归测试 verify.js 达 326 项断言全通过'
        ]
      },
      {
        version: '1.7.3',
        date: '2026-09-11',
        title: '拖拽添加设备落在鼠标指示位置（与点击竖列区分）',
        changes: [
          '拖拽添加与点击添加区分：点击调色板仍走「左对齐竖列」自动排布；从调色板拖拽到画布松手时，设备落在鼠标指示的位置（拖放点居中），不再被重排到竖列锚点',
          'addDeviceAt 增加 useColumn 参数：拖拽路径传 false 跳过 placeNewDevice 列重排，仅点击路径 useColumn 默认 true 走竖列',
          '列游标 colSlot 仅服务于点击竖列；拖拽手动落点不影响列游标逻辑',
          '回归测试 verify.js 达 309 项断言全通过'
        ]
      },
      {
        version: '1.7.2',
        date: '2026-09-11',
        title: '新建设备改为左对齐竖列排布（从整体左上角空白起）',
        changes: [
          '新建设备放置策略重构：从「当前拓扑整体」左上角空白起，左对齐、自上而下、等间距排成一列（行高 = 设备高 + 36px 间距），不再随机散布在图中空白位置',
          '连续点击设备库添加多台设备时，沿同一列依次下移、左对齐且行间距完全一致；首台落在整体左上角空白，后续紧贴上一台下方',
          '列游标 colSlot 在拓扑结构变动（清空 / 加载场景 / 删除设备 / 手动拖拽设备结束）时自动归零，下一轮新建重新从整体左上角空白排起',
          '保留左上角空白列优先（整体左侧一列），左侧贴边时再落到整体正下方一列，确保新列与已有拓扑留有 30px 间距且不重叠',
          '回归测试 verify.js 达 299 项断言全通过'
        ]
      },
      {
        version: '1.7.1',
        date: '2026-09-10',
        title: '新设备自动排布到空白区域，不再叠在一起',
        changes: [
          '新增设备时自动避让：以目标位置为起点做网格螺旋外扩搜索，找到第一个不与任何已有设备重叠的位置（含 30×36px 最小留白，并把端口指示灯行计入设备高度）',
          '连续点击设备库添加多台设备时依次错开排布，拖拽放置落在已有设备上时同样自动让开到最近的空白位',
          '新设备若被排到可视区之外，自动平移画布使其可见（不改变缩放）',
          '坐标换算 clientToContent 增加无 CTM 时的兜底（画布矩形 + 视图变换），极端环境下拖拽添加仍可用',
          '回归测试 verify.js 达 298 项断言全通过'
        ]
      },
      {
        version: '1.7.0',
        date: '2026-09-10',
        title: '拓扑交互增强：数量徽标 / 平行连线 / 虚线跟随 / 悬浮小窗',
        changes: [
          '已连线数量改为手机 App 未读消息样式的圆角胶囊徽标（品牌蓝底白字，非红色），未连线的设备不再显示徽标；设备宽度预留徽标位置，长主机名不再与徽标重叠',
          '同一对设备之间的多条连线自动平行错开：按设备对分组后沿连线法向等间距平移，两端锚点只沿设备边框滑动，不再完全重叠；只剩一条时自动回到基准位置',
          '端口连线时新增跟随鼠标的虚线：点击起点端口后出现虚线与光标圆点实时跟随，点击另一设备端口即建立链路，按 Esc 或再次点击起点可取消',
          '拓扑元素悬浮信息小窗：鼠标移到设备显示型号/类型/端口数/链路数/VLAN/IP 摘要，移到端口显示状态/配置/对端，移到链路显示两端设备端口与两端状态；小窗不拦截鼠标事件',
          '坐标换算增加兜底（拿不到 SVG CTM 时用画布矩形 + 视图变换换算），极端情况下连线与拖拽仍可用',
          '回归测试 verify.js 达 286 项断言全通过'
        ]
      },
      {
        version: '1.6.1',
        date: '2026-09-09',
        title: '逐字输出改为逐行占用空间 + 长输出不再秒出',
        changes: [
          '修复「先留出整块空白再逐行显示」：打字机改为一行一行 appendChild 新节点，屏幕空间随输出逐行增长（此前一次性建好所有空行节点，空节点也占高度）',
          '修复 display interface 等长输出仍然是秒出的问题：原先超过 240 行会直接放弃动画，现放宽到 3000 行，并改为按总时长上限自动提速（673 行 / 2 万字符约 5 秒滚动完）',
          '命令回显行立即完整出现，输出行才开始逐字揭示，回车后的观感更接近真实设备',
          'ping -t 的新行会排入当前动画队列尾部，不再打断正在刷的那一行',
          '回归测试 verify.js 达 250 项断言全通过'
        ]
      },
      {
        version: '1.6.0',
        date: '2026-09-09',
        title: 'PC 持续 ping（ping -t）+ 逐字输出提速调优',
        changes: [
          'PC / 服务器终端新增 ping -t：持续探测目标，每 1 秒一行，Ctrl+C 中断并给出收发统计（已发送/已接收/丢失率/往返 min-avg-max）',
          '持续 ping 每次探测都重新计算转发路径：链路断开或交换机端口 shutdown 立即变为 Request time out，恢复后自动回到 Reply',
          '修复端口 down 时提示「源地址不存在」的误导：仍取网卡已配置地址，正确显示为 Request time out',
          'PC ping 同时支持 -n <次数> 指定探测次数；ping -t 运行期间输入框只读，只能 Ctrl+C 中断（贴近真实终端）',
          '逐字输出速度调慢：380 字符/秒、行间停顿 30ms、单次总时长上限 5 秒，回显节奏更接近真实设备',
          '排查并确认所有有输出的命令路径（命令执行 / Tab 候选 / ? 帮助 / printOut / 首屏横幅 / 持续任务）均已接入逐字揭示',
          '回归测试 verify.js 达 247 项断言全通过'
        ]
      },
      {
        version: '1.5.0',
        date: '2026-09-09',
        title: '终端逐字逐行输出（贴近真实设备回显）',
        changes: [
          '终端屏幕改为「一行一节点」渲染，命令回显与输出按行拆分，为逐字揭示提供基础',
          '新增打字机效果：执行 display / ping 等命令后，输出像真实设备一样逐字逐行刷出，行末带轻微停顿',
          '输出过程中末行显示闪烁方块光标；按任意键、回车、空格或点击屏幕可立即跳到完整内容（回车只快进、不误提交命令）',
          '单次输出总时长上限约 2.6 秒，长输出自动提速；超过 240 行（如 display current-configuration）自动关闭动画避免卡顿',
          '动画只作用于显示层：命令结果仍立即完整写入会话 buffer，历史回放与自动化测试不受影响',
          '新增 setTyping() 开关，自动化回归可关闭动画；回归测试 verify.js 达 226 项断言全通过'
        ]
      },
      {
        version: '1.4.1',
        date: '2026-09-03',
        title: 'ping / tracert 命令去歧义 + 关于面板收尾',
        changes: [
          '修复系统视图下 ping 192.168.10.10 报 Error: Ambiguous command 的问题（ping <ip> 与 ping <word> 同时匹配）；tracert 同步修复',
          '引擎新增 <host> token：接受 IPv4 地址或主机名，一条命令同时覆盖「ping IP」与「ping 主机名」',
          '关于面板移除「当前版本」行后清理残留死变量',
          '新增 .gitattributes，全仓统一 LF，根治 Contents API 同步把 CRLF 推上远程的问题',
          '回归测试 verify.js 达 210 项断言全通过'
        ]
      },
      {
        version: '1.4.0',
        date: '2026-09-03',
        title: '关于面板 + 迭代版本管理 + GitHub 发布',
        changes: [
          '新增「关于」按钮（位于帮助按钮旁）：展示作者、联系方式、GitHub 仓库地址、当前版本号与更新日志',
          '建立迭代版本号管理机制（自 1.0.0 起，按日汇总版本跨度，回滚修改不记录）',
          '新增 version.json / js/core/version.js（运行时版本数据源）/ CHANGELOG.md（GitHub 展示）',
          '初始化 Git 仓库并发布至 GitHub（reginofchaos/h3c-sim），建立 Release 与版本标签',
          '约定：以后每次更新自动更新版本号与更新记录，并同步 GitHub'
        ]
      },
      {
        version: '1.3.0',
        date: '2026-09-03',
        title: '自查修复：tracert 逐跳显示',
        changes: [
          '修复 tracert / tracert6 只显示目的地、不逐跳展开的问题（现正确逐跳展开中间路由器）',
          'IPv6 双栈模块全覆盖自检，无新增缺陷',
          '回归测试 verify.js 达 180 项断言全通过'
        ]
      },
      {
        version: '1.2.0',
        date: '2026-09-02',
        title: 'IS-IS 路由进程 + Route-Policy',
        changes: [
          'IS-IS 路由进程（is-level / network-entity / import-route），接口 isis enable / cost / circuit-level / circuit-type',
          'Route-Policy 多节点（if-match acl|ip-prefix、apply cost|preference|tag|next-hop）真实过滤与改写路由属性',
          '新增场景 6：IS-IS + Route-Policy 实验',
          '修复 display isis peer 主机名显示、undo route-policy 节点删除失败',
          '回归测试 verify.js 达 142 项断言全通过'
        ]
      },
      {
        version: '1.1.0',
        date: '2026-09-01',
        title: '广域网 / NAT / VRRP / IPv6 四大模块 + 体验修复',
        changes: [
          '广域网接入模块(WAN)：Serial 口 PPP/HDLC 封装、PAP/CHAP 认证与状态机',
          'NAT 地址转换：地址池 / NAPT / 静态 NAT / 内部服务器(DNAT) + 真实转发与会话表',
          'VRRP 网关冗余：主备选举、虚拟网关、故障切换与抢占',
          'IPv6 双栈端到端转发：ipv6 地址 / 静态路由、forwardPath6、真实 ping6 / tracert6、display ipv6 *',
          '拓扑 UI 优化：设备动态宽度、链路标签浮层、面板重显按钮、右侧设备详情',
          '保存/导出三重兜底（File System Access API / msSaveOrOpenBlob / 手动复制弹窗）',
          '4 个场景增加「实验目标 / 步骤 / 预期」',
          'CLI 修复：help 列表显示完整子句、dis cu 展示已连默认端口、接口名四种写法统一解析',
          '修复 IF_ABBR 与 Serial 端口名冲突、undo route-policy 死命令等',
          '回归测试 verify.js 由 73 项提升至 172 项全通过'
        ]
      },
      {
        version: '1.0.0',
        date: '2026-08-31',
        title: '项目立项 / 核心首发',
        changes: [
          '纯前端 H3C Comware 风格交换机 / 路由器仿真终端（无框架、无构建步骤、原生 JS）',
          '核心转发引擎：L2/L3 转发、STP、ping / tracert 全网仿真',
          'CLI 引擎：视图体系、? 帮助、Tab 补全、历史、undo',
          '命令模块：基础管理 / 二层(VLAN/STP/聚合/镜像) / 三层 / 静态·RIP·OSPF·BGP 路由 / ACL / QoS / 安全(AAA/SSH/Telnet/802.1X) / 网络管理(SNMP/NTP/日志) / 监控(display 系列)',
          '拓扑编辑器：拖拽添加、端口到端口连线、链路状态指示、设备删除 / 重置',
          '工程存取：保存/读取(localStorage)、保存/打开工程文件(.json)、导出/导入 .cfg 配置',
          'PC / Server 主机 CLI（ipconfig / ping / tracert / set ip 等）',
          '4 个实验教学场景',
          '回归测试脚本 verify.js（73 项断言）',
          '修复 monitor.js 语法错误、state.js 导出漏字段、sim.js 数据指向错误、loadScenario 连线索引错位、sysname 视图受限、新建设备默认 hostname 等'
        ],
        note: '2026-08-31 当日曾对拓扑 UI 做一轮优化后又整体回滚，按「回滚的修改不记录」约定未列入本日志。'
      }
    ]
  };
})(window.H3C);
