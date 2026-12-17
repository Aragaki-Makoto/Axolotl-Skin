# 自定义爬宠

打开 Windows 文件资源管理器，在地址栏输入 `%LOCALAPPDATA%\AxolotlSkin\Pet`。这个目录只属于当前 Windows 用户。通过 Axolotl Skin 启动的窗口通常在保存后 1–2 秒自动更新，不用重启或编译。建议先把原文件复制到别处备份。

## 直接替换图片

放入透明背景的 `pet.png` 或 `pet.gif`，默认朝右。两者同时存在时优先 GIF。可选的 `idle.png`、`idle.gif` 用于休息，`click.png`、`click.gif` 用于点击。只放一张 pet.png 也能移动、转身和点击。每个文件上限 2 MiB，建议 128 × 96 像素以内，不要使用带大片透明留白的图片。显示宽度最大 110 像素。建议对动画敏感的用户使用静态 PNG。

## 修改爬宠源文件

用 UTF-8 文本编辑器打开 `pet.json`，也可以让 Codex 帮你编辑。这里定义了像素图、动画帧和移动参数。图片优先于字符画，编辑字符画时请先移走对应图片。JSON 使用英文双引号，不支持注释和末尾多余逗号。只读取数据，不执行目录里的脚本。

| 字段 | 含义 |
| --- | --- |
| name | 悬停时显示的名字 |
| height | 显示高度，12–72 像素 |
| speed | 每秒移动 0–240 像素，0 为静止 |
| facing | 原图朝向，right 或 left |
| walkMs / restMs | 每次行走和休息的基础毫秒数，会随机延长。restMs 为 0 时不休息 |
| blinkMs / frameMs | 眨眼间隔和行走动画每帧毫秒数 |
| palette | 单个字符对应一个六位十六进制颜色，英文句点表示透明 |
| frames.idle | 静止像素图。每行一个字符串，各行等宽，最多 128 列、96 行 |
| frames.blink / alert / tail | 可选的眨眼、抬头、摇尾图。缺省时用静止图 |
| frames.walk | 行走动画，按播放顺序放入多张像素图 |

例如把下面的内容保存成 pet.json 即可得到一只两帧小绿虫。

```json
{
  "name": "青豆",
  "height": 24,
  "speed": 42,
  "frameMs": 240,
  "palette": {"g": "#98d2a4", "e": "#243741"},
  "frames": {
    "idle": [".....gg.", ".gggggeg", "gggggggg", ".g..g.g."],
    "walk": [
      [".....gg.", ".gggggeg", "gggggggg", ".g..g.g."],
      [".....gg.", "..ggggeg", "gggggggg", "..g..g.g"]
    ]
  }
}
```

恢复默认外观时把自定义文件改成其他名字或移出目录。安装包不会覆盖已有的 pet.json。卸载会保留个人文件。更新安装器后如需新模板，可以从源码包的 src 目录复制。
