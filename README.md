# 桂林天鹅湖 · 西岸露营《两把椅子》 V1.3.7

**[进入 V1.3.7 工程与换机指南](west-bank-07/README.md)**　·　[下载独立工程包和实机视频](https://github.com/leefugui38-cmyk/swan-lake-camp-v2/releases/tag/v1.3.7)

本次归档对应西岸第三人称试玩第 07 版。游戏、源码和 Blender 双人工程都在 `west-bank-07/`。直接用 Chrome 打开该目录里的 `index.html`。继续开发前先在该目录运行 `npm ci` 和 `npm run dev`。

下方保留 V1.2 沿湖漫步的独立入口与旧版说明。根目录的 `dist/` 和启动器仍指向旧版。

---

# 桂林天鹅湖 · 沿湖漫步 V1.2

[实时漫步](https://guilin-swan-lake-walk.corallark14.chatgpt.site/) · [东南观云](https://guilin-swan-lake-walk.corallark14.chatgpt.site/#sky137) · [午后光影](https://guilin-swan-lake-walk.corallark14.chatgpt.site/#afternoon) · [峰后流霞](https://guilin-swan-lake-walk.corallark14.chatgpt.site/#peaks)

本版用桂林当地时间驱动太阳位置、山水光影和云层。按 WASD 沿岸行走，拖动视角，按 T 调节时间和风。手机端用左侧摇杆移动。

## 运行网页版

仓库内的 `dist/` 已经打包，可以在仓库根目录直接运行。

```sh
python3 -m http.server 8798 --bind 127.0.0.1 --directory dist
```

在浏览器打开 [本地试玩](http://127.0.0.1:8798/)。希望离线体验时，先拉取 Git LFS 文件，再打开 `湖岸风影/桂海晴岚_湖岸风影.html`。根目录早期启动器打开的是 `Web/index.html`。

## 获取完整工程

Blender 工程、模型、体积云、大型离线页和视频使用 Git LFS。安装 Git LFS 后执行以下命令。

```sh
git lfs install
git clone https://github.com/leefugui38-cmyk/swan-lake-camp-v2.git
cd swan-lake-camp-v2
git lfs pull
git lfs fsck
```

- 当前主场景为 [桂海晴岚 · 湖岸风影](湖岸风影/桂海晴岚_湖岸风影.blend)，制作环境为 Blender 5.3。根目录的工程保留了早期制作阶段。
- [source](source/) 包含 Three.js、着色器、Blender 脚本与构建输入。[Web](Web/) 包含基础模型和早期离线页面。
- [云光精修](云光精修/) 包含最新云层的前后对照、Cycles 渲染和[验收记录](云光精修/验收记录.md)。
- [使用说明](使用说明.md) 记录历次制作流程。建议在副本中运行重建脚本，保护手工编辑内容。

## 构建当前分享版

使用 Node.js 24，在完整拉取 LFS 文件后，从仓库根目录执行以下命令。

```sh
cd source
npm install
node share-build.cjs
```

运行 `node share-build.cjs --offline` 可生成湖岸风影离线单文件。仓库将分享版构建输出统一放在根目录的 `dist/`，对应原工程的 `share-lake-v12/dist/`。公开部署仅使用 `dist/`，工程文件保留在私有仓库。

旧版可从 [V1.2 迁移前的备份分支](https://github.com/leefugui38-cmyk/swan-lake-camp-v2/tree/backup/before-v1.2-20261222) 取回。
