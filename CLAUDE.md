# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

AI 聊天前端，类似豆包。Vue 3 + Vite + TypeScript，后端 API 预期运行在 `http://localhost:3000`。

## 命令

```sh
npm run dev          # 开发服务器（热更新）
npm run build        # 类型检查 + 生产构建
npm run type-check   # 仅类型检查（vue-tsc）
npm run preview      # 预览生产构建
```

## 架构

```
src/
├── api/chat.ts         # 后端 API 封装（axios），所有接口函数和请求/响应类型
├── store/chatStore.ts  # Pinia store，全部聊天状态和业务逻辑
├── types/chat.ts       # 前端展示类型（Message, Session, AttachedFile）
├── views/Chat.vue      # 唯一页面组件（~230 行，模板 + 逻辑）
├── views/Chat.scss     # Chat.vue 的 scoped 样式（~380 行）
├── utils/
│   ├── index.ts        # generateId()
│   └── markdown.ts     # marked + highlight.js 封装，renderMarkdown(text) → HTML
├── styles/global.scss  # html/body 全局重置
├── App.vue             # 根组件，直接渲染 <Chat />（不走 router-view）
├── router/index.ts     # 路由实例化但 routes 为空，预留扩展
└── main.ts             # 入口：挂载 Vue + Pinia + Router + ElementPlus + 全局样式
```

**数据流：**
```
Chat.vue → store  action → api/chat.ts → POST/GET/DELETE → http://localhost:3000
                ↕                              ↕
           Pinia state                后端 agent 应用
          (reactive UI)              (会话持久化 + AI + 文件)
```

## 后端 API 约定

后端不可用时，store 中所有操作都有 try/catch 降级为本地模式。

| 方法 | 端点 | 说明 |
|------|------|------|
| `sendMessage(message, sessionId?, fileIds?)` | `POST /api/chat` | 发送消息，返回 `{reply, sessionId}` |
| `listSessions()` | `GET /api/sessions` | 会话列表（不含消息体） |
| `getSession(id)` | `GET /api/sessions/:id` | 单个会话详情（含 messages） |
| `createSession(title)` | `POST /api/sessions?title=` | 创建会话 |
| `deleteSession(id)` | `DELETE /api/sessions/:id` | 删除会话 |
| `renameSession(id, title)` | `PUT /api/sessions/:id?title=` | 重命名 |
| `uploadFile(file, onProgress?)` | `POST /api/files/upload` | 上传文件（multipart），返回 `{file: {id, name, size}}` |
| `deleteFile(fileId)` | `DELETE /api/files/:id` | 放弃已上传文件，通知后端取消缓存 |
| `healthCheck()` | `GET /api/health` | 健康检查 |

## 关键设计

- **多轮对话**：`sendUserMessage` 携带 `currentSessionId`，后端根据 sessionId 关联上下文
- **消息缓存**：`messagesCache: Record<string, Message[]>` 按 sessionId 缓存，切换会话时优先读缓存
- **乐观更新**：重命名先更新本地 UI，再异步同步后端；文件上传先加入本地列表再逐步更新状态
- **文件上传**：先上传（POST /api/files/upload）拿到 fileId，发送消息时携带 fileIds 引用；上传中禁止发送；× 移除时通知后端 `deleteFile`；发送完成后本地清空附件列表
- **Markdown 渲染**：AI 消息（role=assistant）通过 `v-html="renderMarkdown()"` 渲染，用户消息保持纯文本
- **样式**：Chat.scss 使用 `:deep()` 穿透 scoped 样式处理 markdown-body 内部元素
