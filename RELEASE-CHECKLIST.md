# 《青瓦镇》APK 打包 + 广告 SDK + TapTap 上架操作清单

> 对应任务：H5 原型已上线（架构已按可打包设计）→ 本清单是把原型变成 TapTap 可上架 APK 的完整路线图。

## 一、APK 打包方案（推荐顺序）

### 方案 A：Capacitor 打包（推荐）
1. `npm init` 后安装：`npm i @capacitor/core @capacitor/cli @capacitor/android`
2. `npx cap init 青瓦镇 com.qingwa.town --web-dir=.`（web-dir 指向当前 H5 目录）
3. `npx cap add android` → `npx cap sync` → 用 Android Studio 打开 `android/` 出包
4. 优势：WebView 壳 + 官方插件体系，后续接广告 SDK 有成熟社区插件

### 方案 B：轻量 WebView 壳
- 手写一个 Android 工程：WebView 全屏加载本地 `assets/index.html`，启用 `setJavaScriptEnabled`
- 通过 `addJavascriptInterface` 暴露 `QingWaNative` 对象 —— 与游戏内 `AdBridge.available()` 的检测代码对应：
  ```js
  // 游戏已预留的接入点（index.html 中 AdBridge）：
  // APK 环境检测：window.QingWaNative && window.QingWaNative.showRewardedAd
  // H5 环境：自动降级为模拟广告，业务代码零改动
  ```

## 二、广告 SDK 接入（激励视频）

| 事项 | 穿山甲（巨量引擎） | 优量汇（腾讯） |
|---|---|---|
| 主体要求 | 企业或个体工商户 | 企业或个体工商户 |
| 接入方式 | Android SDK / GroMore 聚合 | Android SDK / 聚合 |
| 对接点 | 替换 `AdBridge.showRewarded` 的 JSBridge 实现 | 同左 |

**接入原则**（已在游戏中实现，直接对应）：
- 事件双倍、离线收益翻倍、赈灾免单、节庆加办 → 全部走 `AdBridge.showRewarded(onReward)` 单一入口
- 打包时只需替换这一层的实现，游戏逻辑不用动

## 三、TapTap 上架材料清单（现在就开始办）

| 材料 | 说明 | 周期 |
|---|---|---|
| 软件著作权证书 | 中国版权保护中心登记，游戏全名《青瓦镇》 | 2~6 周（可加急）|
| 开发者账号 | TapTap 开发者中心注册 + 实名认证（个人可试，企业主体更稳）| 1~3 天 |
| 广告主体资质 | 穿山甲/优量汇开户，需营业执照（个体户也行）| 3~7 天 |
| 游戏 ICON | 512×512 PNG（可用已生成的像素素材裁剪）| 即可 |
| 宣传图 | 3~5 张手机截图 + 1 张封面 | 游戏内截图 |
| 宣传视频 | 30 秒以内（可选但强烈建议）| — |
| 内容合规自查 | 无历史虚无内容、无赌博机制（开箱抽卡需公示概率）、适龄提示 | 即可 |
| 防沉迷/未成年人 | 单机游戏按规范接入实名与时长限制声明 | 按模板填写 |

**审批节奏预期**：首次提审 1~2 周，常见驳回原因：软著信息与游戏名不一致、图标/截图与实际内容不符、缺少适龄提示。

## 四、上线后迭代路线

1. **v0.2**：补齐 6 张高级建筑像素贴图（当前为 emoji 占位）→ AgentEarth 余额充足后生成
2. **v0.3**：CloudBase 云存档（换机不丢档，宣传卖点）
3. **v0.4**：数值打磨 + 新事件池扩充（目标 30+ 事件）
4. **v1.0**：APK 打包 + 广告 SDK + TapTap 提审

## 五、当前版本已知边界（H5 原型）

- 高级建筑（茶馆/工坊/义庄/书院/城隍庙/码头）暂用 emoji 占位
- 离线收益、模拟广告为 H5 演示逻辑，APK 环境替换为真实 SDK
- 码头"临河加成"、满意度民变出局等深度机制待 v0.2+ 实现
