# CS2 跑图练习插件（路线 B：CounterStrikeSharp + BotController）

基于 **Metamod:Source 2.x + CounterStrikeSharp + CS2-Bot-Controller** 打造的 CS2 官方竞技地图跑图练习工具，直接运行在官方原版地图上（无需反编译地图或烘焙光照），支持：

- **移动路线指引**：地面发光指引线、方向箭头与目标光圈，走到节点自动推进
- **道具瞄点指引**：站位金色光圈、空中 3D 靶心瞄点、准星角度实时微调提示（红 → 黄 → 绿）与投掷检测
- **中文屏幕提示**：中心 HTML HUD 实时展示步骤、任务说明与操作提示
- **Bot 移动 / 开枪 / 丢道具**：支持游戏内亲自录制 Bot 动作（含 Subtick、走位、开枪、丢雷）并持久化保存，支持在路线节点触发回放、定点压制开火、抛投道具或切换为原生 AI 实战交火
- **零侵入本机测试**：通过 NTFS 硬链接复用 Steam CS2 大文件，**不修改 Steam 主目录，不影响官匹 VAC**

---

## 一、快速上手（3 步开练）

1. **启动本地测试服**
   双击根目录下的 `启动测试服.bat`（默认加载 `de_inferno` 炼狱小镇，监听端口 `27015`）。
   > 启动脚本会自动临时映射一个纯英文虚拟盘符（如 `S:`）以规避 Windows 下 Metamod 不支持中文路径的问题，关闭服务器后会自动清理，所有文件仍保存在 `d:\cs地图` 中。

2. **进入服务器**
   正常打开 CS2 客户端，按 `~` 打开控制台，输入：
   ```text
   connect 127.0.0.1:27015
   ```

3. **开始练习**
   进图后在游戏聊天框输入：
   ```text
   !rp start
   ```
   即可启动内置的 **Inferno 香蕉道控图与 B 点进攻示范** 路线。

---

## 二、常用指令速查（游戏聊天框输入）

### 练习控制
| 指令 | 说明 |
| :--- | :--- |
| `!rp help` | 显示中文指令菜单 |
| `!rp list` | 查看当前地图所有可用剧本 |
| `!rp start [剧本id或序号]` | 启动指定剧本（不填默认启动第 1 个） |
| `!rp restart` | 重开当前剧本 |
| `!rp next` / `!rp prev` | 手动跳到下一步 / 返回上一步 |
| `!rp tp` | 传送到当前步骤站位 |
| `!rp loop` | 开关「单点道具循环练习模式」（投完不自动跳步，反复练同一个点） |
| `!rp stop` | 停止练习并清空所有指引 |
| `!rp pos` | 打印当前坐标和准星角度（Pitch / Yaw） |

### 游戏内录制自定义路线与瞄点
| 指令 | 说明 |
| :--- | :--- |
| `!rp new <id> <中文名称>` | 以当前脚下为起点新建草稿剧本（例：`!rp new inferno_a1 Inferno A1 进攻`） |
| `!rp wp add [步骤标题]` | 在当前脚下添加一个移动路点 |
| `!rp path add` | 给最后一个步骤追加路径拐角点（让指引线贴合墙角转弯） |
| `!rp wp undo` | 撤销最后一个步骤 |
| `!rp nade add <类型> <投法> <名称>` | 采集当前站位和准星角度录入道具瞄点（类型：`smoke`/`flash`/`molotov`/`incgrenade`/`he`；投法：`left`/`right`/`both`/`jump`/`run`/`run_jump`） |
| `!rp combat [步骤标题]` | 添加一个交火清点步骤 |
| `!rp save` | 将当前草稿保存为 JSON 文件（位于插件 `data/maps/<地图名>/scenarios/`） |

### Bot 动作录制、回放与绑定
| 指令 | 说明 |
| :--- | :--- |
| `!rp bot rec <动作名>` | 开始录制你的动作（移动、急停开枪、丢道具等全流程） |
| `!rp bot stop` | 结束录制并保存到本地 `.bcclip` 文件 |
| `!rp bot play <动作名> [CT\|T]` | 立即让一个 Bot 回放刚才录的动作检查效果 |
| `!rp bot list` | 列出当前地图所有已保存的 Bot 动作片段 |
| `!rp bot bind <动作名> [CT\|T] [延迟秒] [ai]` | 将录好的动作绑定到当前剧本最后一步（末尾加 `ai` 表示回放到位后自动切换为原生 AI 对枪） |
| `!rp bot addshoot [CT\|T] [武器名]` | 把你当前站位和朝向保存为「Bot 定点开火压制」事件 |
| `!rp bot addnade [CT\|T] [道具武器名]` | 把你当前站位和朝向保存为「Bot 定点丢道具」事件 |
| `!rp bot addai [CT\|T] [武器名]` | 把你当前站位保存为「敌方实战 AI Bot 站位」事件 |
| `!rp bot reset` | 重置并冻结所有 Bot |

---

## 三、维护与迁移说明

- **修改代码后重新部署**：双击 `编译并部署插件.bat`；如果服务器正在运行，在服务器黑框里输入 `css_plugins reload Cs2RoutePractice` 即可热重载。
- **Steam 更新 CS2 后**：双击 `CS2更新后同步测试服.bat`（几秒内重新同步硬链接，不会覆盖你保存的剧本和录制文件）。
- **未来迁移到租服（如 DatHost / Linux 云服务器）**：
  1. 在租用的 Linux 服务器上安装对应版本的 Metamod:Source 2.x、CounterStrikeSharp（Linux）和 BotController（Linux MM + CSS-API）。
  2. 将 `server\game\csgo\addons\counterstrikesharp\plugins\Cs2RoutePractice` 整个文件夹（包含编译产物与你录好的 `data/` 目录）通过 SFTP 上传到远端服务器的同路径，重启即可使用。
