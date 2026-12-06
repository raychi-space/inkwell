# inkwell

RayChi 的内容管理台，使用 React 和 Vite。通过 [wellspring](https://github.com/raychi-space/wellspring) 登录、编辑和发布内容。

## 本地开发

使用 Node.js 26，并先本地启动 wellspring。

```bash
npm ci
npm run dev
```

开发入口默认在 `http://127.0.0.1:5173`。Vite 将本地 `/api` 请求转发到 `RAYCHI_API_URL`，默认值是 `http://127.0.0.1:8080`。

## 验证

```bash
npm run lint
npm run format:check
npm run test:auth
npm run test:cache
npm run build
```

浏览器回归使用 `npm run test:writing`。macOS 使用 Chrome，Linux CI 安装 Playwright Chromium。

第三方许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 内容管理

筛选或翻页失败时，列表保留最近一次成功加载的结果，同时标明这些结果对应的条件和页码。可用「重试」重新查询当前条件。编辑后返回内容管理会恢复原行焦点；内容已离开当前筛选时，焦点回到列表标题。

## 文章编辑

粘贴 Markdown 源文到文章正文时，标题、粗体、列表和 GFM 表格会转换为可编辑内容。按一次撤销即可恢复粘贴前的正文。普通文本直接插入，剪贴板图片会自动上传。

编辑页的「保存工作稿」保存私有版本。「预览发布」打开发布信息表单，只有在其中点击「确认发布」后访客才会看到更新。取消预览会放弃本次表单修改，已保存的正文仍可继续编辑。历史版本、导出、回收站和助手开合位于「更多操作」。
保存发布信息或确认发布遇到版本冲突时，预览保留当前输入并暂停发布。单独保存工作稿时遇到冲突，可以从编辑页打开预览核对。最新工作稿读取失败可重新读取，点击「载入最新工作稿」后回到编辑区核对。

## 拾阅管理

在「拾阅管理 → 采集来源」添加 RSS、检查订阅和触发采集。「助手管理 → 拾阅模型」配置 AIHOT 的处理模型与调用限额。管理连接异常时可以刷新重试。

## 个人设置

头像、昵称和密码各自编辑、保存和取消。昵称保存后更新管理台显示名，沿用当前登录会话。修改密码需要当前密码和两次新密码，成功后使用新密码重新登录。页面会在离开实际有未保存修改的编辑时提醒。改密错误显示在对应输入下，提交后定位到首个错误。

## 访问地图

访问统计根据日期、IP、地区和来源筛选显示地图，在原始记录保留期内去重并按地区合并。查询失败时保留上次结果，重试沿用失败时提交的筛选条件。底图来自 [Natural Earth](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/)。
