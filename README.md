# 果刃 · Fruitblade

> 按住手指划过 —— 切开水果。粒子飞溅、果汁四散、三连切触发慢动作。
> 四个世界 · 二十四个关卡 · 无尽模式 · 浅色 / 深色 · 可安装的 PWA。

![](preview/home-dark.jpg)

| 深色 · 关卡 | 浅色 · 游戏 | 结算 |
| --- | --- | --- |
| ![](preview/world-dark.jpg) | ![](preview/game-light.jpg) | ![](preview/result-dark.jpg) |

> 更多截图见 `preview/`（深/浅色首页、世界地图、游戏、设置、横屏、桌面端）。

## 跑起来

纯静态站点，无构建步骤、无依赖、无网络请求（除自身文件）。

```bash
./serve.sh            # http://127.0.0.1:8910/
# 或
python3 -m http.server 8910 --bind 127.0.0.1
# 或任意静态服务器，例如 npx serve .
```

> Service Worker 与「安装到桌面」需要 `https://` 或 `localhost` / `127.0.0.1`。

## 玩法

| 操作 | 效果 |
| --- | --- |
| 按住并滑动 | 刀锋跟随手指，划过水果即切开（鼠标同样支持） |
| 一次划过 ≥ 2 个水果 | 连切加成，额外加分 |
| 一次划过 ≥ 3 个水果 | 触发慢动作（×0.32 时间流速，连击不断） |
| 切到炸弹 | 失去一颗心，连击清零 |
| 金色果实 | 基础 +100 分，并额外触发慢动作 |

- 连击窗口 1.6 秒；倍率从 ×1.2 一路升到 ×3.6（疾风）。
- 每关 60 秒上下，达到目标分过关；1 / 2 / 3 星对应目标分的 100% / 120% / 145%。
- 零失误（无炸弹、无漏果）通关会得到一枚皇冠。
- 每通关一个世界的 3 个关卡，解锁下一个世界。
- 无尽模式：三条命，越切越快，纪录保存在本地。

## 项目结构

```
index.html                 单页外壳 + 图标精灵 + 全部界面结构
manifest.webmanifest       PWA 清单（standalone、图标、快捷方式）
sw.js                      Service Worker（导航网络优先，静态资源 SWR）
src/styles.css             设计系统：深/浅双主题、响应式布局、动效
src/data.js                世界 / 关卡 / 水果参数 / 星级与解锁规则
src/store.js               localStorage 存档（节流写盘、隐私模式降级）
src/audio.js               Web Audio 实时合成音效与生成式背景音乐
src/game.js                Canvas 2D 引擎：抛射、刀光、切半、粒子、慢动作
src/main.js                界面编排、路由、PWA 安装、前后台音频生命周期
assets/icons/              矢量图标 + 渲染好的 192/512/maskable/apple-touch 图标
preview/                   界面截图（10 张 JPEG，共约 350 KB）
```

## 技术要点

**全程序化生成，零素材**
所有水果、切面、粒子、刀光都由 Canvas 2D 路径在运行时绘制；所有音效（切果、金果、
炸弹、连击、胜负）与背景音乐都由 Web Audio 的振荡器 / 噪声 / 滤波器实时合成。
整个站点只有 4 个 PNG（图标，共约 260 KB），没有音频或图片素材。

**刀锋判定**
按 `pointermove` 的合并事件取点，对每一小段做「线段—圆」相交测试，
并把同一次划动的命中累计到 `strokeHits`，因此快速连划、多指同时切都能正确判定。

**慢动作**
用 `timeScale` 缩放物理与生成节奏（真实时间仍驱动连击窗口与倒计时），
配合径向压暗、速度线与音效收束做视听提示；触发与退出都做过平滑插值。

**低帧率友好**
计时使用「墙钟」`rawDt`（封顶 0.25s），物理使用限幅后的 `dt`，
因此 20 FPS 的设备和 120 FPS 的设备倒计时一致，不会出现「慢动作倒计时」。

**iOS / PWA 音频**
1. 所有解锁都发生在 `pointerdown` / `touchend` / `click` 的同步调用栈里。
2. `navigator.audioSession.type = 'playback'`（Safari 16.4+）绕过静音拨片，
   让主屏幕 PWA 能像游戏一样发声。
3. 每次解锁都播放 1 采样静音 buffer，真正点亮音频通路。
4. 切后台：停调度器 + `suspend()`；回前台：`resume()` + 静音 buffer 兜底 +
   重新锚定音乐时钟 —— 绝不补发积压音符（避免恢复瞬间的「音符爆炸」）。
5. 若系统仍拒绝恢复（来电、其他 App 抢占），暂停面板会提示「轻触继续」，
   任意一次轻触即可重新解锁；`pagehide` / `pageshow` 与 `audioSession` 的
   `interrupted` 事件都做了兜底。

**PWA**
- 导航请求网络优先、3.2 秒超时回落缓存，离线可开。
- 静态资源 stale-while-revalidate；版本升级 `skipWaiting` + 客户端提示。
- 清单含 192/512/maskable 图标与两个快捷方式（继续 / 无尽）。
- 非 HTTPS 环境自动跳过注册，避免本地 file:// 打开时报错。

**可访问性**
按钮都有 `aria-label`；对话框有 `role="dialog"` / `aria-modal`；
键盘 `Space` 暂停、`Esc` 关闭；支持 `prefers-reduced-motion` 与设置里的「减少动效」；
浅色 / 深色都做了对比度检查。

## 体积

| 部分 | 大小 |
| --- | --- |
| HTML + CSS + 全部 JS（含 Service Worker） | ≈ 181 KB（未压缩，gzip 后约 50 KB） |
| 图标（4 个 PNG + 1 个 SVG） | ≈ 260 KB |
| 预览截图（10 张 JPEG） | ≈ 350 KB |
| 音频 / 图片素材 | **0** |

首页首屏只加载 6 个文件，没有任何第三方脚本、字体或追踪。

## 自动化验证

用无头 Chromium（移动端 390×844，DPR 2）跑过：

- 首页 → 世界 → 关卡 → 暂停 → 结算 → 下一关 / 重试 / 回主页 全链路
- 一刀三果触发慢动作、连切加成、炸弹扣心与「心用完」结算
- 前后台切换：`AudioContext` 由 `running` → `suspended` → `running`，音乐调度恢复
- Service Worker 激活、14 项资源预缓存、断网后重载仍可开局
- 360 / 320 / 390 / 430 宽度与横屏 844×390 无横向溢出
- 全程无 console error / page error

## 许可

示例项目，可自由修改取用。
