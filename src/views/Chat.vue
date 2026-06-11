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
        <!-- 附件预览 上传文件后显示 -->
        <div v-if="store.attachedFiles.length > 0" class="attach-bar">
          <div
            v-for="(f, i) in store.attachedFiles"
            :key="i"
            class="attach-item"
            :class="f.status"
          >
            <span class="attach-icon">📄</span>
            <span class="attach-name">{{ f.name }}</span>
            <span class="attach-size">{{ formatSize(f.size) }}</span>

            <!-- 进度条 -->
            <template v-if="f.status === 'uploading'">
              <span class="attach-progress-bar">
                <span class="attach-progress-fill" :style="{ width: f.progress + '%' }"></span>
              </span>
              <span class="attach-pct">{{ f.progress }}%</span>
            </template>

            <!-- 完成 -->
            <span v-else-if="f.status === 'done'" class="attach-done">✓</span>

            <!-- 失败：重试 -->
            <span
              v-else
              class="attach-retry"
              title="上传失败，点击重试"
              @click="retryFile(i)"
            >↻</span>

            <!-- 移除 -->
            <el-button
              class="attach-remove"
              size="small"
              text
              circle
              @click="store.removeFile(i)"
            >×</el-button>
          </div>
        </div>

        <!-- 输入行 -->
        <div class="input-row"> 
          <el-button
            class="attach-btn"
            circle
            :disabled="store.loading"
            title="上传文件（txt / pdf）"
            @click="triggerFileInput"
          >📎</el-button>
          <el-input
            v-model="inputText"
            class="input-textarea"
            type="textarea"
            :rows="3"
            placeholder="输入消息，Enter 发送，Shift+Enter 换行"
            :disabled="store.loading"
            @keydown.enter="handleKeydown"
          />
        </div>

        <!-- 隐藏的文件选择器 -->
        <input
          ref="fileInputRef"
          type="file"
          accept=".txt,.pdf"
          hidden
          @change="onFileChange"
        />

        <!-- 清空当前会话消息（仅本地清空页面，不影响后端历史） -->
        <div class="btn-group">
          <el-button @click="store.clearCurrentChat()" :disabled="store.loading">
            清空
          </el-button>
          <el-button
            type="primary"
            @click="sendMsg"
            :disabled="store.loading || (!inputText.trim() && !hasDoneFiles)"
          >
            发送
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, nextTick, computed } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import { useChatStore } from '@/store/chatStore'
import { renderMarkdown } from '@/utils/markdown'

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB

const store = useChatStore()
const inputText = ref('')
const msgRef = ref<HTMLDivElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

// ================================================================
// 文件上传
// ================================================================
const hasDoneFiles = computed(() => store.attachedFiles.some(f => f.status === 'done'))

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + 'B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB'
  return (bytes / (1024 * 1024)).toFixed(1) + 'MB'
}

const triggerFileInput = () => {
  fileInputRef.value?.click()
}

const onFileChange = (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  // 重置 input，允许重复选择同一文件
  input.value = ''

  // 格式校验
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext !== 'txt' && ext !== 'pdf') {
    ElMessage.error('仅支持 txt 和 pdf 文件')
    return
  }

  // 大小校验
  if (file.size > MAX_FILE_SIZE) {
    ElMessage.error(`文件大小不能超过 ${formatSize(MAX_FILE_SIZE)}`)
    return
  }

  // 数量限制
  if (store.attachedFiles.length >= 5) {
    ElMessage.error('最多上传 5 个文件')
    return
  }

  store.uploadFile(file)
}

const retryFile = (index: number) => {
  const f = store.attachedFiles[index]
  if (f?._file) {
    store.removeFile(index)
    store.uploadFile(f._file)
  }
}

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

<style scoped lang="scss" src="./Chat.scss"></style>
