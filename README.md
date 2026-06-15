# AI Chat

AI 聊天前端应用，类似豆包。Vue 3 + Vite + TypeScript + Element Plus。

## 功能

- 多轮对话（sessionId 关联上下文）
- 会话管理（新建、切换、重命名、删除）
- 文件上传（txt / pdf），支持进度显示和重试
- Markdown 渲染（代码语法高亮）
- 后端不可用时自动降级为本地模式

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Vue 3 (Composition API + `<script setup>`) |
| 构建 | Vite |
| 语言 | TypeScript |
| 状态管理 | Pinia |
| 路由 | Vue Router |
| UI 库 | Element Plus |
| HTTP | Axios |
| Markdown | marked + highlight.js |
| CSS | SCSS |

## 项目结构

```
src/
├── api/chat.ts         # 后端 API 封装
├── store/chatStore.ts  # Pinia store（聊天状态 + 业务逻辑）
├── types/chat.ts       # 类型定义
├── views/
│   ├── Chat.vue        # 主页面组件
│   └── Chat.scss       # 组件样式
├── utils/
│   ├── index.ts        # generateId()
│   └── markdown.ts     # Markdown 渲染
├── styles/global.scss  # 全局样式重置
├── App.vue             # 根组件
├── router/index.ts     # 路由
└── main.ts             # 入口
```

## 开发

```sh
npm install            # 安装依赖
npm run dev            # 启动开发服务器
npm run build          # 生产构建
npm run type-check     # 类型检查
```

后端 API 预期运行在 `http://localhost:3000`。参考 [CLAUDE.md](CLAUDE.md) 了解完整 API 约定和架构设计。
