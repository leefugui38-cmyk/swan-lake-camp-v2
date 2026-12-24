# 《两把椅子》 V1.3.7

桂林天鹅湖 · 西岸 60 × 50 米 · 第三人称单人试玩 07

[操作手记](PLAY.md) · [发行版与实机录像](https://github.com/leefugui38-cmyk/swan-lake-camp-v2/releases/tag/v1.3.7) · [人物与动作截图](preview/)

![阿禾接茶的实机画面](preview/tea.jpg)

## 在另一台电脑上接着做

**只想先看效果**　用有私有仓库访问权的账号登录 GitHub，进入上述发行版，下载 `WestBank-v1.3.7.zip`，完整解压，双击 `west-bank-07/index.html`，使用支持 WebGL 2 的 Chrome 打开。这个包可独立编辑，不含 Git 历史。游戏内按 V 切换人物，手记里可确认 V1.3.7。操作进度由浏览器保存在本机，不随源码同步。

**准备持续开发并把修改推回仓库**　推荐使用 Git 和 Node.js 24，先登录有该仓库权限的 GitHub 账号。装有 GitHub CLI 的电脑可以先运行 `gh auth login`，然后 `gh auth setup-git`。在准备存放项目的目录打开终端，执行以下命令。它们仅检出这次的游戏目录和根目录说明，避免下载旧版的大体积场景。

```sh
git clone --no-checkout --filter=blob:none https://github.com/leefugui38-cmyk/swan-lake-camp-v2.git
cd swan-lake-camp-v2
git sparse-checkout set --no-cone "/west-bank-07/" "/README.md" "/.gitattributes" "/.gitignore"
git switch -c work/west-bank-next v1.3.7
cd west-bank-07
npm ci
npm run build
npm run verify
npm run dev
```

在 Chrome 打开 [本地游戏](http://127.0.0.1:18707/)。保存源码后刷新页面，按 Ctrl+C 停止本地服务。若端口已被占用，可设置环境变量 `PORT`，以终端输出的网址为准。若已完整克隆仓库，可直接从仓库根目录执行 `git switch -c work/west-bank-next v1.3.7` 及后面的命令。已建立过该分支时用 `git switch work/west-bank-next`。

- 使用 VS Code 或 Codex 打开 `west-bank-07` 文件夹。请改 `src/` 和 `data/`，不要直接改打包后的 HTML。
- `npm run build` 生成 `out/index.html`。它不会覆盖归档入口。初次换机可用 `npm run verify` 核对输入文件并检查重建结果。主动改动源码后，版本基准校验将提示差异，这是正常的。
- 新版本满意后，在该工作分支更新版本和打包入口，再用 `git status` 检查变动，提交并推送自己的分支。不要移动 `v1.3.7` 标签。需要找回这一版时，按本页命令在新目录从标签检出。
- 本版的两个 Blender 文件是完整二进制文件，单独检出 07 目录无需 Git LFS。若还要使用根目录的 V1.2 历史工程，按仓库原说明拉取 Git LFS 资源。

## 从哪儿开始改

| 内容 | 入口 |
| --- | --- |
| 露营任务、相机、对话、两人交互和本地存档 | `src/game.js` |
| 身体姿态、座椅、落脚和握姿 | `src/actors.js`、`src/weight.js`、`src/feet.js`、`src/touch.js`、`src/grips.js` |
| 双人蒙皮、眼睑和白模切换 | `src/skinrig.js` |
| 桌椅、茶具和天幕 | `src/gear.js`、`src/tarp.js` |
| 场景加载、桂林时间、天气、光照和云 | `src/main.js`、`src/solar.js`、`src/guilin.mjs`、`src/weather.js`、`src/atmosphere.js` |
| 网页界面和版本标识 | `src/screen.html`、`src/style.css`、`package.json` |
| 导出人物及模型 | `blender/`、`tools/export.cjs`、`data/` |

## Blender 角色制作

使用 Blender 5.3 打开 [双人定妆工程](blender/characters.blend)，第 1 帧为中立姿势，第 36 帧为定妆姿势。另附 [原始精雕白模](blender/clay.blend) 和着色脚本。材质和图像已打包。保留两个人物集合、骨骼名、权重、网格名称及 `region` 属性。两个角色各有 23 根骨骼。网页手部由抓握网格接管，导出时会跳过静态手。行走和递茶等动作由游戏运行时计算。

1. 在工作分支编辑并保存 `blender/characters.blend`。保存文件后，在此目录运行 `npm run export`。脚本以后台方式处理副本，在 `out/models/` 输出检查用 GLB 与压缩资源。
2. 确认后运行 `npm run export -- --apply`，更新 `data/hero.bin` 和 `data/guest.bin`。随后刷新开发页或重新构建。只有加上 `--apply` 才会替换运行资源。
3. 从精雕白模重新着色可用 `npm run export -- --dress-clay`。结果在 `out/models/characters.blend`，不会改动原工程。如重新调整了服装和脸部材质，优先使用定妆工程直接导出。
4. 路径未识别时可指定 Blender 可执行文件。macOS 示例为 `export BLENDER="/Applications/Blender.app/Contents/MacOS/Blender"`，Windows PowerShell 示例为 `$env:BLENDER="C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"`。

`npm run unpack` 会将本版湖景、主角和阿禾的运行网格解到 `out/models/`，可导入 Blender。湖景入口为 `model.glb`。云、水、树、天鹅、摆件和角色动作还需要网页代码。保留版的完整湖景工程位于仓库原 V1.2 目录体系，本目录只包含本次游戏使用的场景数据和双人 Blender 工程。

## 测试和边界

本机验证使用 Chrome。运行 `npm test` 检查从搬椅到起身的流程，运行 `npm test -- --mobile` 检查模拟触屏和摇杆。测试截图与报告输出至 `out/checks/`。测试时钟仅用于本地自动验收和实机视频，试玩包不提供调时入口。双击网页版按设备时间换算桂林时间，联网时请求 Open-Meteo。开发服务使用本机时钟；天气缺测时场景使用默认风云。这里没有发布凭据或生产托管服务。

标签 `v1.3.7` 对应此前标为 07 的修订版。标注版本时仅更改网页标题、加载页、地名下方文字和操作手记，保留原有游戏代码、角色造型及存档键。录屏为标注前同一版游戏的无界面实机画面。

项目素材许可见 [Three.js](src/three-LICENSE.txt) 和 [角色素材声明](src/media-notice.txt)。

