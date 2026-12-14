# H3C 网络仿真实验室 · H3C Network Simulation Lab

[中文](#中文) | [English](#english)

---

<a id="中文"></a>
## 中文

> 《计算机网络设备配置》课程配套教学工具 —— 纯前端、零依赖的 H3C（Comware）风格交换机 / 路由器仿真终端。

[![当前版本](https://img.shields.io/badge/version-1.9.11-blue)](CHANGELOG.md)
[![许可](https://img.shields.io/badge/license-教学用途-green)](LICENSE)

### 简介

H3C 网络仿真实验室是一个**纯前端、无构建步骤**的网络设备配置仿真环境，模仿 H3C Comware V7 的命令行风格，可用于课堂实验、课后练习与演示。打开网页即可使用，所有数据保存在浏览器本地（localStorage），无需服务器。

### 功能特性

- **命令行终端**：视图体系（用户 / 系统 / 接口 / 协议视图）、`?` 帮助、`Tab` 补全、`↑/↓` 历史、`undo` 回退。
- **命令覆盖**：基础管理、二层（VLAN / STP / 链路聚合 / 端口镜像）、三层、静态 / RIP / OSPF / BGP 路由、ACL、QoS、安全（AAA / SSH / Telnet / 802.1X）、网络管理（SNMP / NTP / 日志）与监控（`display` 系列）。
- **真实转发仿真**：L2/L3 转发、STP 阻塞、ping / tracert 全网端到端验证（含 IPv4 与 IPv6 双栈）。
- **高级模块**：广域网 PPP/HDLC 接入、NAT（地址池 / NAPT / 静态 / 内部服务器）、VRRP 网关冗余、IS-IS 路由 + Route-Policy、IPv6 双栈。
- **拓扑编辑**：拖拽添加设备、端口到端口连线、链路状态指示、设备删除 / 重置。
- **工程与配置存取**：保存/读取（localStorage）、导出/打开工程文件（`.json`）、导出/导入设备配置（`.cfg`）。
- **实验场景**：内置多套实验教学场景，含实验目标 / 步骤 / 预期结果；覆盖 VLAN 划分与 trunk、静态路由、OSPF、RSTP、广域网 PPP/HDLC、NAT、IS-IS + Route-Policy、VRRP 网关冗余、IPv6 双栈，以及 **VLAN 跨网段访问（三层交换 Vlan-interface 网关互访）**。
- **选中高亮增强**：选中设备的描边加粗至 3.5px、填充提亮并叠加青色发光（drop-shadow），在深色画布上一眼可辨（此前仅 2.5px 细描边，几乎看不出）。
- **悬浮交互**：PC / 服务器悬浮窗显示 MAC 地址；端口连线中点空白即取消；设备库悬浮显示设备简介与常用使用场景。

### 快速开始

直接用浏览器打开 `index.html` 即可；或将其作为静态站点部署（任意静态托管均可）。

### 版本与更新日志

迭代版本号自 **1.0.0** 起，按日汇总版本跨度，回滚的修改不记录。完整历史见 [CHANGELOG.md](CHANGELOG.md)。

| 版本 | 日期 | 要点 |
| --- | --- | --- |
| 1.9.11 | 2026-12-15 | 统一所有文字最小字号为 12px；实验配置命令改用等宽 Console 字体 |
| 1.9.10 | 2026-12-15 | 实验步骤与配置命令逐条对应，移除执行按钮与进度；学员在终端手动逐步配置并验证 |
| 1.9.9 | 2026-12-14 | 全部实验改为默认未预配置、按步骤引导配置；提供单步执行、执行下一步、重置与进度提示 |
| 1.9.8 | 2026-12-08 | 新增 Telnet、SSH、基本 ACL、高级 ACL 四个内置实验场景；配套场景加载与行为回归探针 |
| 1.9.7 | 2026-12-08 | PC 端 telnet/ssh 客户端 + 网络设备 VTY 登录与 ACL 联动；修复 ACL 源匹配与 VTY ACL 命令歧义 |
| 1.9.6 | 2026-12-07 | ACL 全面核对与修复：display this / display acl 显示完整 rule，undo acl 各写法可删除并清理引用；终端区域独立 A-/A+ 字号缩放（不影响整页） |
| 1.9.5 | 2026-09-21 | 补齐 V7 两层 STP 开关：新增 stp global enable（全局）与 undo stp global enable，并修复全局关闭后仍生成端口状态 |  
| 1.9.4 | 2026-09-21 | display stp 修复：端口段由硬编码假端口改为逐端口真实状态（角色/开销/指定桥），未连接端口不再显示 |  
| 1.9.3 | 2026-09-15 | 转发引擎修复：不对称 trunk↔access 链路 native-VLAN 错划导致跨 VLAN 假通 |  
| 1.9.2 | 2026-09-15 | 发版缓存根治：index.html 资源引用加 ?v=版本号，更新后强制回源，避免新旧 JS 混杂 |  
| 1.9.1 | 2026-09-15 | 视图跳转修复：`vlan` / `ospf` / `acl` 等导航命令可在任意配置视图直接执行（含接口视图 → VLAN 视图） |  
| 1.9.0 | 2026-09-15 | 接口视图之间可直接跳转 + `interface range` 批量配置（`[设备名-if-range]` 提示符） |  
| 1.8.0 | 2026-09-15 | 新增「STP 环路与端口阻塞实验」（三台交换机三角形环路）+ 修复 undo stp priority |  
| 1.7.9 | 2026-09-15 | 新增「VLAN 跨交换机跨网段访问实验」（核心三层 + 接入二层）+ 修复三层路径穿越二层交换机 / STP 根端口 |  
| 1.7.8 | 2026-09-14 | 新增「VLAN 跨网段访问（三层交换）实验」场景 |
| 1.7.7 | 2026-09-12 | 选中高亮增强 + 设备库悬浮窗补充简介与使用场景 |
| 1.7.6 | 2026-09-11 | 悬浮交互增强：PC 显示 MAC / 点击空白取消连线 / 设备库悬浮详情 |
| 1.7.5 | 2026-09-11 | PC 状态面板显示 MAC 地址（与转发实际 MAC 一致） |
| 1.7.4 | 2026-09-11 | 新增 display vlan brief，修正 MAC/ARP 表学习、修复三层交换机 VLANIF 恒 down |
| 1.7.3 | 2026-09-11 | 拖拽添加设备落在鼠标指示位置（与点击竖列排布区分） |
| 1.7.2 | 2026-09-11 | 新建设备改为左对齐竖列排布 |
| 1.7.1 | 2026-09-10 | 新设备自动避让空白区 + 自动平移画布使其可见 |
| 1.7.0 | 2026-09-10 | 拓扑交互增强：数量徽标 / 平行连线 / 虚线跟随 / 悬浮小窗 |
| 1.6.1 | 2026-09-09 | 逐字输出逐行占位 + 长输出不再秒出 |
| 1.6.0 | 2026-09-09 | PC 持续 ping（ping -t）+ 逐字输出节奏调优 |
| 1.5.0 | 2026-09-09 | 终端逐字逐行输出（贴近真实设备回显） |
| 1.4.1 | 2026-09-03 | ping/tracert 去歧义 + 关于面板收尾 |
| 1.4.0 | 2026-09-03 | 关于面板 + 迭代版本管理 + GitHub 发布 |
| 1.3.0 | 2026-09-03 | 自查修复 tracert 逐跳显示 |
| 1.2.0 | 2026-09-02 | IS-IS 路由 + Route-Policy |
| 1.1.0 | 2026-09-01 | 广域网 / NAT / VRRP / IPv6 四大模块 |
| 1.0.0 | 2026-08-31 | 项目立项 / 核心首发 |

### 作者与联系

- 作者：烧坏的内存条
- 邮箱：zyztonorrow@qq.com
- GitHub：<https://github.com/reginofchaos/h3c-sim>

### 许可

教学用途 · 自由用于课堂实验。

---

<a id="english"></a>
## English

> A teaching tool for the *Computer Network Device Configuration* course — a pure-frontend, zero-dependency H3C (Comware) style switch / router simulation terminal.

[![Version](https://img.shields.io/badge/version-1.9.11-blue)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-Educational-green)](LICENSE)

### Introduction

H3C Network Simulation Lab is a **pure-frontend, build-free** network device configuration simulation environment that mimics the H3C Comware V7 command-line style. It is suitable for in-class labs, after-class practice, and demonstrations. Just open the page in a browser — all data is stored locally in the browser (localStorage), and no server is required.

### Features

- **Command-line terminal**: view system (user / system / interface / protocol views), `?` help, `Tab` completion, `↑/↓` history, `undo` rollback.
- **Command coverage**: basic management, Layer 2 (VLAN / STP / link aggregation / port mirroring), Layer 3, static / RIP / OSPF / BGP routing, ACL, QoS, security (AAA / SSH / Telnet / 802.1X), network management (SNMP / NTP / logging), and monitoring (`display` family).
- **Realistic forwarding simulation**: L2/L3 forwarding, STP blocking, end-to-end ping / tracert verification across the whole network (IPv4 and IPv6 dual-stack).
- **Table learning visualization**: switch MAC table (source MAC recorded on the **ingress port**), ARP table (maintained only by **routers / PCs / switches with L3 interfaces such as VLANIF**), and `display vlan brief` (alias `dis vlan bri`) to see all VLANs and member ports at a glance. PC / server status panel shows the real MAC, identical to the one used in forwarding.
- **Advanced modules**: WAN PPP/HDLC access, NAT (address pool / NAPT / static / inside server), VRRP gateway redundancy, IS-IS routing + Route-Policy, IPv6 dual-stack.
- **Topology editor**: drag-and-drop devices, port-to-port links, link status indicators, device deletion / reset.
- **Project & config storage**: save/load (localStorage), export/open project files (`.json`), export/import device config (`.cfg`).
- **Lab scenarios**: several built-in teaching scenarios with objectives / steps / expected results — covering VLAN/trunking, static routing, OSPF, RSTP, WAN PPP/HDLC, NAT, IS-IS + Route-Policy, VRRP gateway redundancy, IPv6 dual-stack, and **inter-VLAN routing via a Layer-3 switch**.
- **Selection highlight**: selected device gets a bolder 3.5px stroke, brighter fill and a cyan glow — clearly visible on the dark canvas.
- **Hover interactions**: PC / server hover tip shows the MAC; clicking blank cancels a link; palette hover shows device intro and common use cases.

### Quick Start

Simply open `index.html` in a browser, or deploy it as a static site (any static host works).

### Versions & Changelog

Iterative versioning starts at **1.0.0**, summarized per day; rolled-back changes are not recorded. Full history: [CHANGELOG.md](CHANGELOG.md).

| Version | Date | Highlights |
| --- | --- | --- |
| 1.9.11 | 2026-12-15 | Raised all text below 12px to 12px; lab commands now use a monospace Console font |
| 1.9.10 | 2026-12-15 | Rewrote all lab steps to pair each instruction with its exact commands; removed execution buttons and progress, leaving a pure manual guide |
| 1.9.9 | 2026-12-14 | All labs now start unconfigured with guided step-by-step commands, single-step execution, reset, and progress display |
| 1.9.8 | 2026-12-08 | Added four built-in labs: Telnet, SSH, basic ACL, and advanced ACL, with scenario loading and behavior probes |
| 1.9.7 | 2026-12-08 | PC telnet/ssh clients + device VTY login with ACL enforcement; fixed ACL source matching and VTY ACL command ambiguity |
| 1.9.6 | 2026-12-07 | ACL overhaul: display this / display acl now print full rule match conditions; all undo acl variants delete ACL and clear references; terminal-only A-/A+ font zoom without page-level zoom |
| 1.9.5 | 2026-09-21 | V7 two-layer STP switches: added stp global enable / undo stp global enable (global) alongside interface-level stp enable; fixed stale port states after global disable |
| 1.9.4 | 2026-09-21 | display stp fix: port section now prints real per-port STP state instead of one hardcoded fake port; unlinked (down) ports no longer shown |
| 1.9.3 | 2026-09-15 | Forwarding-engine fix: asymmetric trunk↔access link misclassifies vlan by native-VLAN on return path, causing false cross-VLAN reachability |  
| 1.9.2 | 2026-09-15 | Release cache fix: index.html resource URLs carry ?v=version so the browser/CDN is forced to re-fetch on each release, eliminating stale-JS mixing |  
| 1.9.1 | 2026-09-15 | View jump fix: `vlan` / `ospf` / `acl` and other navigation commands work from any config view (incl. interface view → VLAN view) |  
| 1.9.0 | 2026-09-15 | Jump between interface views directly + `interface range` batch configuration (`[device-if-range]` prompt) |  
| 1.8.0 | 2026-09-15 | New lab: STP loop & port blocking (triangle topology); fix undo stp priority |  
| 1.7.9 | 2026-09-15 | New lab: inter-VLAN routing across switches (L3 core + L2 access, trunk uplink); fix L3 path through L2 switch & STP root port |  
| 1.7.8 | 2026-09-14 | New lab scenario: inter-VLAN routing via Layer-3 switch (Vlan-interface gateway) |
| 1.7.7 | 2026-09-12 | Selection highlight + palette tooltip adds intro & use cases |
| 1.7.6 | 2026-09-11 | Hover UX: PC shows MAC / click blank cancels link / palette shows device details |
| 1.7.5 | 2026-09-11 | PC status panel shows MAC address (consistent with forwarding MAC) |
| 1.7.4 | 2026-09-11 | Add `display vlan brief`; fix MAC/ARP table learning; fix L3 switch VLANIF always down |
| 1.7.3 | 2026-09-11 | Drag-drop device lands at cursor (distinct from click column layout) |
| 1.7.2 | 2026-09-11 | New devices placed in left-aligned vertical column |
| 1.7.1 | 2026-09-10 | New devices auto-avoid overlap + auto pan canvas into view |
| 1.7.0 | 2026-09-10 | Topology UX: count badge / parallel links / dashed follow / hover tip |
| 1.6.1 | 2026-09-09 | Per-line typewriter placeholder + long output no longer instant |
| 1.6.0 | 2026-09-09 | PC continuous ping (ping -t) + typewriter pacing tuning |
| 1.5.0 | 2026-09-09 | Terminal typewriter line-by-line output |
| 1.4.1 | 2026-09-03 | ping/tracert disambiguation + About panel cleanup |
| 1.4.0 | 2026-09-03 | About panel + iterative versioning + GitHub release |
| 1.3.0 | 2026-09-03 | Self-check fix: tracert hop-by-hop display |
| 1.2.0 | 2026-09-02 | IS-IS routing + Route-Policy |
| 1.1.0 | 2026-09-01 | WAN / NAT / VRRP / IPv6 four major modules |
| 1.0.0 | 2026-08-31 | Project kickoff / core first release |

### Author & Contact

- Author: 烧坏的内存条 (Burnt Memory Stick)
- Email: zyztonorrow@qq.com
- GitHub: <https://github.com/reginofchaos/h3c-sim>

### License

Educational use · Free for classroom experiments.
