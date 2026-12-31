# 本地开发与测试 · Development

准备 Node.js 24 或更新版本、pnpm 11.25.0 和 Chrome。请在仓库根目录执行下列命令。

Use Node.js 24 or newer, pnpm 11.25.0 and Chrome. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

按 Ctrl+C 停止开发服务器。分别执行以下命令进行测试和打包。

Stop the development server with Ctrl+C. Run the following checks and build the offline kit.

```sh
pnpm test
pnpm build
pnpm test:e2e
pnpm package:browser
```

- 构建产物位于 `dist/RowRecheck.html`，浏览器试用包在同一目录。解压后离线打开 `Guide.html`。将环境变量 `KIT_PATH` 指向解压目录，运行 `node scripts/verify-browser.cjs` 验证内置样表和导出。
- 端到端测试使用本机端口 4381。若使用已安装的 Edge，可将 `BROWSER_CHANNEL` 设为 `msedge`。四个历史迁移用例依赖旧版构建文件，缺少对应文件时自动跳过。
- The standalone app and ZIP appear under `dist/`. Extract the ZIP and open `Guide.html` offline. Set `KIT_PATH` to the extracted folder and run `node scripts/verify-browser.cjs` to check sample imports and exports.
- Browser tests use local port 4381. Set `BROWSER_CHANNEL` to `msedge` for an installed Edge browser. Four migration tests need archived builds. They skip when the corresponding file paths are absent. Set `RC1_HTML`, `RC3_HTML`, `RC4_HTML` and `RC5_HTML` to trusted local builds to run them.

## 提交改动 · Contributions

请说明复现步骤和预期结果，修复核对逻辑时附上回归测试。只使用合成数据。禁止提交真实业务数据、个人信息、凭据和本地备份。

Include reproduction steps and expected results. Add a regression test for comparison changes. Use synthetic data only. Keep real business records, personal details, credentials and local backups out of issues and patches.
