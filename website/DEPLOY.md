# 部署官网

官网是静态文件。安装包继续从 GitHub Releases 下载，不要把 `.exe` 或 `.dmg` 放到网站目录里分发。

本地预览：

```text
npm run site:dev
```

浏览器打开 `http://localhost:5174`。

构建：

```text
npm run site:build
```

产物在 `website/dist/`。

## GitHub Pages

这是默认托管方式，不需要自己的域名。

1. 把包含 `website/` 的提交推到 GitHub 仓库 `lei-happy/commandhub`。
2. 打开仓库 **Settings → Pages**。
3. **Build and deployment** 的 Source 选 **GitHub Actions**。
4. 等待 **Deploy website** 工作流跑完。
5. 页面地址一般是：

```text
https://lei-happy.github.io/commandhub/
```

以后更新官网，推送 `website/` 的改动即可。工作流会重新构建并发布。

如果仓库是私有的，需要 GitHub 方案支持 Pages。当前仓库是公开的，可以直接用。

## 群晖（可选）

如果以后仍要放到自己的域名，可以继续用群晖。自定义域名不是必须的。

1. 执行 `npm run site:build`。
2. 把 `website/dist/` 里的全部文件上传到群晖目录，例如 `web/commandhub`。目录里应能直接看到 `index.html`。
3. 用 Web Station 或 nginx 提供这个静态目录。
4. 如需 HTTPS，再配置反向代理、证书和 DNS。

无论哪种托管，Windows 下载都应指向 GitHub Releases 里的 `.exe`。若最新 Release 还没有 `.dmg`，macOS 按钮会回到 Releases 页。
