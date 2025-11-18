# @baosky/plugin-cli (bsx)

> Baosky IDE 插件打包与发布管理工具

`bsx` 是一款用于打包、发布和管理 Baosky IDE 插件的命令行工具。它可以帮助开发者将插件打包成 `.bsx` 格式，并发布到 Baosky 插件市场。

## 目录

- [系统要求](#系统要求)
- [安装](#安装)
- [快速开始](#快速开始)
- [命令参考](#命令参考)
  - [ls - 列出文件](#ls---列出将要打包的文件)
  - [package - 打包插件](#package---打包插件)
  - [publish - 发布插件](#publish---发布插件)
  - [unpublish - 取消发布](#unpublish---取消发布)
  - [show - 显示插件信息](#show---显示插件信息)
  - [search - 搜索插件](#search---搜索插件)
  - [generate-manifest - 生成清单](#generate-manifest---生成清单文件)
  - [verify-signature - 验证签名](#verify-signature---验证签名)
- [配置](#配置)
  - [package.json 配置](#packagejson-配置)
  - [.baoskyignore 文件](#baoskyignore-文件)
- [环境变量](#环境变量)
- [编程接口](#编程接口)
- [目标平台](#目标平台)
- [常见问题](#常见问题)

## 系统要求

- **Node.js**: >= 20.x
- **npm**: >= 6 或 **yarn**: >= 1 < 2
- **baosky**: ^1.0.0

## 安装

### 全局安装

```bash
npm install -g @baosky/plugin-cli
```

或使用 yarn：

```bash
yarn global add @baosky/plugin-cli
```

### 项目内安装

```bash
npm install --save-dev @baosky/plugin-cli
```

### 直接运行（无需安装）

```bash
npx @baosky/plugin-cli --help
```

## 快速开始

### 1. 创建插件项目

确保你的项目包含有效的 `package.json` 文件，并配置好必要的插件信息。

### 2. 打包插件

```bash
bsx package
```

这将在当前目录生成一个 `.bsx` 文件。

### 3. 发布插件

```bash
# 设置 Personal Access Token
export BSCE_PAT=your-personal-access-token

# 发布到市场
bsx publish
```

## 命令参考

### ls - 列出将要打包的文件

列出所有将被打包到 `.bsx` 文件中的文件。

```bash
bsx ls [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `--tree` | 以树形格式显示文件 |
| `--yarn` | 使用 yarn 代替 npm |
| `--no-yarn` | 使用 npm 代替 yarn |
| `--packagedDependencies <path>` | 指定需要打包的依赖 |
| `--ignoreFile <path>` | 指定替代的 .baoskyignore 文件 |
| `--dependencies` | 启用 npm/yarn 依赖检测 |
| `--no-dependencies` | 禁用依赖检测 |
| `--readme-path <path>` | README 文件路径（默认 README.md） |
| `--follow-symlinks` | 递归进入符号链接目录 |

**示例：**

```bash
# 列出所有将要打包的文件
bsx ls

# 以树形格式显示
bsx ls --tree

# 使用 yarn 并指定自定义 ignore 文件
bsx ls --yarn --ignoreFile .customignore
```

---

### package - 打包插件

将插件打包成 `.bsx` 文件。

```bash
bsx package [version] [options]
# 或使用简写
bsx pack [version] [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `-o, --out <path>` | 输出文件路径（默认 `<name>-<version>.bsx`） |
| `-t, --target <target>` | 目标平台架构 |
| `--ignore-other-target-folders` | 忽略其他目标平台文件夹 |
| `--readme-path <path>` | README 文件路径 |
| `--helpdoc-path <path>` | 帮助文档路径 |
| `--changelog-path <path>` | CHANGELOG 文件路径 |
| `-m, --message <message>` | npm version 提交信息 |
| `--no-git-tag-version` | 不创建 git 版本标签 |
| `--no-update-package-json` | 不更新 package.json 版本号 |
| `--githubBranch <branch>` | GitHub 分支（用于相对链接推断） |
| `--gitlabBranch <branch>` | GitLab 分支（用于相对链接推断） |
| `--no-rewrite-relative-links` | 跳过重写相对链接 |
| `--baseContentUrl <url>` | 内容相对链接的基础 URL |
| `--baseImagesUrl <url>` | 图片相对链接的基础 URL |
| `--yarn` / `--no-yarn` | 选择使用 yarn 或 npm |
| `--ignoreFile <path>` | 指定 .baoskyignore 文件 |
| `--no-gitHubIssueLinking` | 禁用 GitHub issue 链接扩展 |
| `--no-gitLabIssueLinking` | 禁用 GitLab issue 链接扩展 |
| `--dependencies` / `--no-dependencies` | 启用/禁用依赖检测 |
| `--pre-release` | 标记为预发布版本 |
| `--allow-star-activation` | 允许使用 `*` 激活事件 |
| `--allow-missing-repository` | 允许缺少仓库 URL |
| `--allow-unused-files-pattern` | 允许未使用的文件匹配模式 |
| `--skip-license` | 允许无许可证文件打包 |
| `--sign-tool <path>` | 签名工具路径 |
| `--follow-symlinks` | 递归进入符号链接 |

**示例：**

```bash
# 基本打包
bsx package

# 打包指定版本
bsx package 1.2.3

# 指定输出路径
bsx package -o ./dist/my-plugin.bsx

# 打包预发布版本
bsx package --pre-release

# 使用签名工具
bsx package --sign-tool /path/to/signtool
```

---

### publish - 发布插件

将插件发布到 Baosky 插件市场。

```bash
bsx publish [version] [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `-p, --pat <token>` | Personal Access Token（默认使用 `BSCE_PAT` 环境变量） |
| `--azure-credential` | 使用 Microsoft Entra ID 认证 |
| `--ignore-other-target-folders` | 忽略其他目标文件夹 |
| `--readme-path <path>` | README 路径 |
| `--changelog-path <path>` | CHANGELOG 路径 |
| `-m, --message <message>` | 提交信息 |
| `--no-git-tag-version` | 不创建 git 标签 |
| `--no-update-package-json` | 不更新 package.json |
| `-i, --packagePath <paths...>` | 发布指定的 .bsx 包文件 |
| `--manifestPath <paths...>` | Manifest 文件路径 |
| `--signaturePath <paths...>` | 签名文件路径 |
| `--sigzipPath <paths...>` | 签名归档路径 |
| `--sign-tool <path>` | 签名工具路径 |
| `--githubBranch <branch>` | GitHub 分支 |
| `--gitlabBranch <branch>` | GitLab 分支 |
| `--baseContentUrl <url>` | 内容基础 URL |
| `--baseImagesUrl <url>` | 图片基础 URL |
| `--yarn` / `--no-yarn` | 选择 yarn 或 npm |
| `--allow-proposed-apis <apis...>` | 允许特定 proposed APIs |
| `--allow-all-proposed-apis` | 允许所有 proposed APIs |
| `--ignoreFile <path>` | ignore 文件路径 |
| `--dependencies` / `--no-dependencies` | 依赖检测 |
| `--pre-release` | 预发布标记 |
| `--tag <tag>` | 发布标签：`release`、`alpha`、`beta`（默认 `alpha`） |
| `--auto-increment <type>` | 自动递增版本：`patch`、`minor`、`major` |
| `--allow-star-activation` | 允许 `*` 激活事件 |
| `--allow-missing-repository` | 允许缺少仓库 |
| `--allow-unused-files-pattern` | 允许未使用的文件模式 |
| `--skip-duplicate` | 版本重复时静默失败 |
| `--skip-license` | 跳过许可证检查 |
| `--follow-symlinks` | 递归符号链接 |

**示例：**

```bash
# 基本发布（使用环境变量中的 PAT）
bsx publish

# 使用指定的 PAT 发布
bsx publish -p your-personal-access-token

# 发布指定版本
bsx publish 1.2.3

# 发布到 release 商店
bsx publish --tag release

# 发布到 beta 商店
bsx publish --tag beta

# 自动递增 patch 版本并发布
bsx publish --auto-increment patch

# 发布预构建的 .bsx 包
bsx publish -i ./dist/my-plugin.bsx
```

---

### unpublish - 取消发布

从插件市场删除已发布的插件。

```bash
bsx unpublish [pluginId@version] [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `-p, --pat <token>` | Personal Access Token |
| `--tag <tag>` | 发布标签：`release`、`alpha`、`beta`（默认 `alpha`） |
| `-f, --force` | 跳过确认提示 |

**示例：**

```bash
# 取消发布当前目录的插件
bsx unpublish

# 取消发布特定版本
bsx unpublish publisher.my-plugin@1.1.0

# 强制取消发布（跳过确认）
bsx unpublish publisher.my-plugin@1.1.0 -f

# 从 release 商店取消发布
bsx unpublish publisher.my-plugin@1.0.0 --tag release
```

---

### show - 显示插件信息(暂不可用)

显示已发布插件的元数据信息。

```bash
bsx show <pluginId> [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `--json` | 以 JSON 格式输出 |

**示例：**

```bash
# 显示插件信息
bsx show publisher.my-plugin

# 以 JSON 格式输出
bsx show publisher.my-plugin --json
```

---

### search - 搜索插件(暂不可用)

在插件市场中搜索插件。

```bash
bsx search <text> [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `--json` | JSON 格式输出 |
| `--stats` | 显示评分和下载数统计 |
| `-p, --pagesize [value]` | 返回结果数量（默认 100） |

**示例：**

```bash
# 搜索插件
bsx search "python"

# 显示统计信息
bsx search "python" --stats

# JSON 格式输出，限制结果数量
bsx search "python" --json --pagesize 50
```

---

### generate-manifest - 生成清单文件

从 `.bsx` 包生成扩展清单文件。

```bash
bsx generate-manifest [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `-i, --packagePath <path>` | **（必需）** .bsx 包路径 |
| `-o, --out <path>` | 输出清单路径（默认 `<packagename>.manifest`） |

**示例：**

```bash
# 生成清单
bsx generate-manifest -i ./my-plugin.bsx

# 指定输出路径
bsx generate-manifest -i ./my-plugin.bsx -o ./my-plugin.manifest
```

---

### verify-signature - 验证签名(暂不可用)

验证签名文件与 `.bsx` 包和清单的一致性。

```bash
bsx verify-signature [options]
```

**选项：**

| 选项 | 说明 |
|------|------|
| `-i, --packagePath <path>` | **（必需）** .bsx 包路径 |
| `-m, --manifestPath <path>` | **（必需）** Manifest 文件路径 |
| `-s, --signaturePath <path>` | **（必需）** 签名文件路径 |

**示例：**

```bash
bsx verify-signature \
  -i ./my-plugin.bsx \
  -m ./my-plugin.manifest \
  -s ./my-plugin.signature.p7s
```

## 配置

### package.json 配置

在 `package.json` 中配置插件的基本信息：

```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "publisher": "your-publisher-name",
  "displayName": "My Awesome Plugin",
  "description": "A brief description of your plugin",
  "engines": {
    "baosky": "^1.0.0"
  },
  "main": "./dist/extension.js",
  "browser": "./dist/web/extension.js",
  "activationEvents": [
    "onCommand:myPlugin.helloWorld"
  ],
  "categories": [
    "Other"
  ],
  "keywords": [
    "keyword1",
    "keyword2"
  ],
  "icon": "images/icon.png",
  "license": "MIT",
  "repository": {
    "type": "git",
    "url": "https://github.com/your-username/my-plugin"
  },
  "contributes": {
    "commands": [
      {
        "command": "myPlugin.helloWorld",
        "title": "Hello World"
      }
    ]
  },
  "extensionKind": ["ui", "workspace"],
  "preview": false,
  "pricing": "Free"
}
```

### .baoskyignore 文件

创建 `.baoskyignore` 文件来排除不需要打包的文件，语法与 `.gitignore` 相同。

**默认忽略的文件：**

```
.baoskyignore
package-lock.json
npm-debug.log
yarn.lock
.git
.DS_Store
*.bsx
*.bsxmanifest
.baosky-test
node_modules
```

**自定义忽略示例：**

```
# 排除源代码
src/**
test/**

# 排除 TypeScript 文件，但保留类型声明
*.ts
!*.d.ts

# 排除开发配置
.eslintrc.js
.prettierrc
tsconfig.json
```

## 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `BSCE_PAT` | Personal Access Token | - |
| `BSCE_MARKETPLACE_URL` | 市场 URL | `localhost:3000` |
| `BSCE_DEV_SERVER_URL` | 开发服务器 URL（alpha/beta） | `http://localhost:8083/plugin/upload` |
| `BSCE_DEV_QUERY_URL` | 开发查询 URL | - |
| `BSCE_DEV_UNPUBLISH_URL` | 开发取消发布 URL | - |
| `BSCE_PROD_SERVER_URL` | 生产服务器 URL（release） | `http://10.25.111.169:8083/plugin/publish` |
| `BSCE_PROD_QUERY_URL` | 生产查询 URL | - |
| `BSCE_PROD_UNPUBLISH_URL` | 生产取消发布 URL | - |
| `BSCE_MARKETPLACE_TIMEOUT` | 请求超时时间（毫秒） | `30000` |
| `BSCE_MARKETPLACE_RETRIES` | 重试次数 | `3` |
| `BSCE_STORE` | 凭证存储方式（`file`/`keytar`） | `file` |
| `BSCE_DEBUG` | 启用调试模式 | - |
| `SOURCE_DATE_EPOCH` | 可重现构建的时间戳 | - |

## 常见问题

### 如何获取 Personal Access Token (PAT)？

请联系 Baosky 插件市场管理员获取 PAT，或在市场平台的用户设置中生成。

### 版本冲突如何处理？

当发布的版本已存在时，可以使用以下方式处理：

```bash
# 自动递增 patch 版本
bsx publish --auto-increment patch

# 跳过重复版本（静默失败）
bsx publish --skip-duplicate
```

### 如何发布预发布版本？

```bash
bsx publish --pre-release --tag alpha
```

### 如何排除测试文件？

在 `.baoskyignore` 文件中添加：

```
test/**
**/*.test.js
**/*.spec.js
```

### 如何查看将要打包的文件？

```bash
bsx ls --tree
```

### 发布到不同的频道有什么区别？

- **alpha**: 内测版本，用于开发测试
- **beta**: 公测版本，用于用户测试
- **release**: 正式版本，面向所有用户

### 如何使用签名？

```bash
# 打包时签名
bsx package --sign-tool /path/to/signtool

# 验证签名
bsx verify-signature -i plugin.bsx -m plugin.manifest -s plugin.signature.p7s
```

## 许可证

MIT License

## 问题反馈

如果您在使用过程中遇到问题或有功能建议，请通过以下方式反馈：

- 提交 Issue
- 发送邮件至技术支持

---

**Baosky Plugin CLI** - 让插件开发与发布更简单
