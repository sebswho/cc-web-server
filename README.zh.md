# remake-claude-code

这是一个用于“接手维护”的仓库初始化版本：在原本只有 `src/` 源码快照的基础上，补齐了标准代码库需要的基础文件与协作文档。

## 当前状态

- 源码：已存在（`src/`，约 1900+ 文件）
- Git：已初始化（`main` 分支）
- 基础元文件：已补齐（`.gitignore`、`package.json`、`tsconfig.json`、README、协作文档）
- 依赖锁定与完整版本：仍需从历史环境/旧 CI/上游仓库恢复
- Bun 启动状态：`bun run dev -- --help` 已可正常运行

## 从代码识别出的技术栈信号

- 运行环境：Node.js 18+，并使用 Bun（代码中存在 `bun:bundle`）
- 语言：TypeScript / TSX
- 形态：CLI Coding Agent（包含 tool/task/plugin 架构）
- 入口：`src/entrypoints/cli.tsx`

## 快速开始

1. 安装环境：
   - Node.js >= 18
   - Bun >= 1.2
2. 安装依赖：
   - `bun install`
3. 可选：扫描第三方依赖导入（用于恢复依赖清单）：
   - `bun run scan:imports`
4. 尝试启动入口：
   - `bun run dev -- --help`

## 目录说明

- `src/`：应用源代码
- `docs/dependency-recovery.md`：依赖恢复说明
- `docs/third-party-imports.txt`：已生成的第三方导入基线清单
- `scripts/scan-imports.mjs`：第三方导入扫描脚本
- `README.md`：英文版说明

## 建议的下一步

1. 从旧同事环境或 CI 产物恢复 lockfile 与精确依赖版本。
2. 在依赖稳定后补齐 lint/format/test 配置。
3. 增加 CI（至少 typecheck + test + build smoke check）。
4. 在 `docs/` 中补充架构图与模块责任人。

## 本地启动兼容说明

为了让这个“缺失部分源码”的快照先能本地运行，仓库里目前包含了一些兼容层：

- `stubs/@ant/*`：私有内部依赖的本地 stub 包
- `stubs/color-diff-napi`：缺失 native 导出时的本地 stub 包
- `src/entrypoints/sdk/` 下的生成文件占位
- `src/skills/bundled/` 下缺失 Markdown 资源的占位文件
- `src/entrypoints/cli.tsx` 中用于非打包运行的 `MACRO` fallback

这些兼容内容都是最小化可运行策略，后续应优先用上游真实源码替换。

## 协作文档

- 贡献指南：`CONTRIBUTING.md`
- 安全策略：`SECURITY.md`
- 变更记录：`CHANGELOG.md`
- 许可状态：`LICENSE`
