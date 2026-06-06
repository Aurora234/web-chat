<template>
  <div class="chat-container">
    <!-- ================================================================ -->
    <!-- 左侧会话列表 -->
    <!-- ================================================================ -->
    <div class="sidebar">
      <el-button type="primary" block @click="store.createNewSession()">
        + 新建对话
      </el-button>

      <div class="session-list">
        <div
          v-for="item in store.sessionList"
          :key="item.id"
          class="session-item"
          :class="{ active: item.id === store.currentSessionId }"
          @click="store.switchSession(item.id)"
        >
          <!-- 行内编辑模式 -->
          <input
            v-if="editingSessionId === item.id"
            v-model="editTitle"
            class="session-input"
            maxlength="30"
            @click.stop
            @keyup.enter="confirmEdit(item.id)"
            @keyup.escape="cancelEdit"
            @blur="confirmEdit(item.id)"
          />

          <!-- 普通显示模式 -->
          <span v-else class="session-title" :title="item.title">{{ item.title }}</span>

          <span class="session-count" v-if="item.message_count > 0">
            {{ item.message_count }}
          </span>

          <!-- 操作按钮（悬停显示） -->
          <el-button
            class="session-action session-edit"
            size="small"
            text
            circle
            @click.stop="startEdit(item.id, item.title)"
          >
            ✎
          </el-button>
          <el-button
            class="session-action session-delete"
            size="small"
            text
            circle
            @click.stop="handleDelete(item.id, item.title)"
          >
            ×
          </el-button>
        </div>

        <!-- 空状态 -->
        <div v-if="store.sessionList.length === 0 && !store.loading" class="empty-sessions">
          暂无对话，点击上方按钮创建
        </div>
      </div>
    </div>

    <!-- ================================================================ -->
    <!-- 右侧聊天区域 -->
    <!-- ================================================================ -->
    <div class="chat-box">
      <!-- 顶部会话标题 -->
      <div class="chat-header" v-if="store.currentSession">
        <span class="current-title">{{ store.currentSession.title }}</span>
      </div>

      <!-- 消息列表 -->
      <div class="message-wrap" ref="msgRef">
        <!-- 空状态 -->
        <div v-if="store.messageList.length === 0 && !store.loading" class="empty-chat">
          开始和 AI 对话吧
        </div>

        <div
          v-for="item in store.messageList"
          :key="item.id"
          class="message-item"
          :class="item.role"
        >
          <div class="avatar">
            {{ item.role === 'user' ? '我' : 'AI' }}
          </div>
          <div
            v-if="item.role === 'assistant'"
            class="content markdown-body"
            v-html="renderMarkdown(item.content)"
          ></div>
          <div v-else class="content">{{ item.content }}</div>
        </div>

        <!-- 加载中 -->
        <div v-if="store.loading" class="loading">
          <span class="dot-pulse"></span>
          AI 思考中...
        </div>
      </div>

      <!-- 输入框 -->
      <div class="input-bar">
        <el-input
          v-model="inputText"
          type="textarea"
          :rows="3"
          placeholder="输入消息，Enter 发送，Shift+Enter 换行"
          :disabled="store.loading"
          @keydown.enter="handleKeydown"
        />
        <div class="btn-group">
          <el-button @click="store.clearCurrentChat()" :disabled="store.loading">
            清空
          </el-button>
          <el-button
            type="primary"
            @click="sendMsg"
            :disabled="store.loading || !inputText.trim()"
          >
            发送
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, nextTick } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useChatStore } from '@/store/chatStore'
import { renderMarkdown } from '@/utils/markdown'

const store = useChatStore()
const inputText = ref('')
const msgRef = ref<HTMLDivElement | null>(null)

// ================================================================
// 行内重命名
// ================================================================
const editingSessionId = ref<string | null>(null)
const editTitle = ref('')

const startEdit = (id: string, currentTitle: string) => {
  editingSessionId.value = id
  editTitle.value = currentTitle
}

const confirmEdit = (id: string) => {
  if (editingSessionId.value !== id) return
  store.renameSession(id, editTitle.value)
  editingSessionId.value = null
}

const cancelEdit = () => {
  editingSessionId.value = null
}

// ================================================================
// 自动滚动到底部
// ================================================================
const scrollToBottom = () => {
  nextTick(() => {
    if (msgRef.value) {
      msgRef.value.scrollTop = msgRef.value.scrollHeight
    }
  })
}

// ================================================================
// 发送消息
// ================================================================
const sendMsg = async () => {
  const text = inputText.value.trim()
  if (!text || store.loading) return

  inputText.value = ''
  await store.sendUserMessage(text)
  scrollToBottom()
}

// ================================================================
// 键盘处理：Enter 发送，Shift+Enter 换行
// ================================================================
const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendMsg()
  }
}

// ================================================================
// 删除会话（需确认）
// ================================================================
const handleDelete = async (id: string, title: string) => {
  try {
    await ElMessageBox.confirm(`确定删除「${title}」？`, '删除确认', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await store.removeSession(id)
  } catch {
    // 用户取消
  }
}

// ================================================================
// 初始化 & 监听
// ================================================================
onMounted(async () => {
  await store.init()
  scrollToBottom()
})

// 消息变化时自动滚动
watch(() => store.messageList.length, scrollToBottom)
</script>

<style scoped lang="scss">
/* ================================================================= */
/* 布局 */
/* ================================================================= */
.chat-container {
  display: flex;
  height: 100vh;
  background: #f5f7fa;
  margin: 0;
  padding: 0;
}

/* ================================================================= */
/* 侧边栏 */
/* ================================================================= */
.sidebar {
  width: 280px;
  background: #fff;
  padding: 16px;
  border-right: 1px solid #e4e7ed;
  display: flex;
  flex-direction: column;
}

.session-list {
  margin-top: 16px;
  flex: 1;
  overflow-y: auto;
}

.session-item {
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: background 0.2s;

  &:hover {
    background: #f0f2f5;

    .session-action {
      opacity: 1;
      visibility: visible;
    }
  }

  &.active {
    background: #0052d9;
    color: #fff;

    .session-action {
      color: #fff;
      &:hover {
        background: rgba(255, 255, 255, 0.2);
      }
    }

    .session-count {
      background: rgba(255, 255, 255, 0.25);
    }

    .session-input {
      color: #fff;
      background: rgba(255, 255, 255, 0.15);

      &:focus {
        background: rgba(255, 255, 255, 0.25);
      }
    }
  }
}

.session-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
}

.session-input {
  flex: 1;
  font-size: 14px;
  padding: 2px 6px;
  border: none;
  border-radius: 4px;
  background: #f0f2f5;
  color: #303133;
  outline: none;
  min-width: 0;

  &:focus {
    background: #e4e7ed;
  }
}

.session-count {
  font-size: 12px;
  background: #e4e7ed;
  color: #909399;
  padding: 2px 8px;
  border-radius: 10px;
  flex-shrink: 0;
}

.session-action {
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.15s;
  font-size: 16px;
  flex-shrink: 0;
}

.empty-sessions {
  text-align: center;
  color: #909399;
  font-size: 14px;
  margin-top: 40px;
}

/* ================================================================= */
/* 聊天区域 */
/* ================================================================= */
.chat-box {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.chat-header {
  padding: 16px 24px;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
}

.current-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.message-wrap {
  flex: 1;
  padding: 24px;
  overflow-y: auto;
}

.empty-chat {
  text-align: center;
  color: #909399;
  font-size: 16px;
  margin-top: 120px;
}

/* ================================================================= */
/* 消息气泡 */
/* ================================================================= */
.message-item {
  display: flex;
  margin-bottom: 20px;

  .avatar {
    width: 40px;
    height: 40px;
    background: #eee;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-right: 12px;
    flex-shrink: 0;
    font-size: 13px;
    color: #606266;
    user-select: none;
  }

  .content {
    max-width: 70%;
    background: #fff;
    padding: 12px 16px;
    border-radius: 12px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 14px;
  }

  &.user {
    flex-direction: row-reverse;

    .content {
      background: #0052d9;
      color: #fff;
      margin-left: auto;
    }

    .avatar {
      margin-left: 12px;
      margin-right: 0;
      background: #0052d9;
      color: #fff;
    }
  }

  &.assistant {
    .avatar {
      background: #e6f4ff;
      color: #0052d9;
    }
  }
}

/* ================================================================= */
/* Markdown 渲染 */
/* ================================================================= */
.markdown-body {
  :deep(p) {
    margin: 0 0 8px;
    &:last-child { margin-bottom: 0; }
  }
  :deep(ul), :deep(ol) {
    padding-left: 20px;
    margin: 4px 0;
  }
  :deep(li) {
    margin-bottom: 2px;
  }
  :deep(h1), :deep(h2), :deep(h3), :deep(h4), :deep(h5), :deep(h6) {
    margin: 12px 0 6px;
    font-weight: 600;
    line-height: 1.4;
  }
  :deep(h1) { font-size: 1.4em; }
  :deep(h2) { font-size: 1.25em; }
  :deep(h3) { font-size: 1.1em; }

  // 行内代码
  :deep(code) {
    background: rgba(0, 0, 0, 0.06);
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 0.9em;
    font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  }

  // 代码块
  :deep(pre) {
    background: #f6f8fa;
    border-radius: 8px;
    padding: 12px 16px;
    overflow-x: auto;
    margin: 8px 0;

    code {
      background: transparent;
      padding: 0;
      font-size: 0.85em;
      line-height: 1.6;
    }
  }

  // 表格
  :deep(table) {
    border-collapse: collapse;
    margin: 8px 0;
    width: 100%;
  }
  :deep(th), :deep(td) {
    border: 1px solid #d0d7de;
    padding: 6px 12px;
    text-align: left;
  }
  :deep(th) {
    background: #f6f8fa;
    font-weight: 600;
  }

  // 引用块
  :deep(blockquote) {
    border-left: 3px solid #0052d9;
    padding: 4px 12px;
    margin: 8px 0;
    color: #666;
    background: rgba(0, 82, 217, 0.04);
  }

  // 分割线
  :deep(hr) {
    border: none;
    border-top: 1px solid #e4e7ed;
    margin: 12px 0;
  }

  // 链接
  :deep(a) {
    color: #0052d9;
    text-decoration: underline;
  }

  // 粗体 / 斜体
  :deep(strong) { font-weight: 600; }
  :deep(em) { font-style: italic; }
}

/* ================================================================= */
/* 加载动画 */
/* ================================================================= */
.loading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 0;
  color: #909399;
  font-size: 14px;

  .dot-pulse {
    width: 8px;
    height: 8px;
    background: #0052d9;
    border-radius: 50%;
    animation: pulse 0.8s infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 0.2; }
    50% { opacity: 1; }
  }
}

/* ================================================================= */
/* 输入区域 */
/* ================================================================= */
.input-bar {
  padding: 16px 24px;
  background: #fff;
  border-top: 1px solid #e4e7ed;
}

.btn-group {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 10px;
}
</style>

<!-- 全局：消除页面级滚动条 -->
<style lang="scss">
html, body {
  margin: 0;
  padding: 0;
  overflow: hidden;
}
</style>
