# 湖野营地 V2 · 桂林天鹅湖

基于 Three.js 的第三人称环湖探索与露营游戏。可在西岸沙坑、北岸草地和东南石岸之间切换，也可以步行经过环湖公路，在北岸进入观景屋。

## 本地运行

使用 Python 3.8 或更新版本，在仓库根目录运行

```sh
python3 -m http.server 8798 --bind 127.0.0.1 --directory dist
```

使用支持 WebGL 的桌面浏览器打开 [本地试玩](http://127.0.0.1:8798/?version=meadows)。macOS 也可双击 `试玩营地暮色.command`。游戏可直接运行，无需安装 Node.js 或重新处理照片。

用 WASD 移动，按住 Shift 奔跑。点击场景后移动鼠标环顾，按 Esc 释放鼠标。按 M 查看地图，数字键 1、2、3 选择装备，按 E 在营位放置。

## 项目结构

- `dist/` 包含可直接编辑的 HTML、样式和 JavaScript 模块。入口为 `index.html` 和 `app.js`。
- `dist/assets/` 包含运行所需的地形、点云、贴图、全景素材、Three.js 和许可文件。
- `tools/` 包含地形与湖岸处理脚本、远景素材、处理报告和行走画面测试。
- `验收画面/` 保留各阶段的实机截图、录像和环湖实走记录。
- `.openai/hosting.json` 是现有 Sites 站点的发布配置。本地开发无需发布权限。

## 开发与验收

修改后先在本机运行，检查三处营位切换、岸边边界、环湖公路和观景屋出入口。需要检查走动时的画面变化，可安装 Node.js、Playwright、pngjs 和 Chromium 后运行

```sh
node tools/check-walking-layers.cjs http://127.0.0.1:8798/
```

只有重新制作素材时才需要 Python 处理工具和原始采集数据。请根据相应脚本准备 NumPy、SciPy、Pillow、OpenCV 和 ONNX Runtime，检查输入路径和模型参数。原始环湖视频、整套照片、外部模型权重与临时重建缓存未随仓库分发。远景生成与修饰说明见 [素材与生成提示](tools/landscape-inputs/素材与生成提示.txt)。
