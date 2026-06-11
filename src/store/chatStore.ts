import { defineStore } from 'pinia'
import type { Message, Session, AttachedFile } from '@/types/chat'
import { generateId } from '@/utils'
import {
  sendMessage,
  listSessions,
  getSession,
  createSession,
  deleteSession,
  renameSession,
  uploadFile,
  deleteFile,
} from '@/api/chat'

export const useChatStore = defineStore('chat', {
  state: () => ({
    /** 会话列表（仅摘要，不含消息） */
    sessionList: [] as Session[],
    /** 当前选中的会话 ID */
    currentSessionId: '' as string,
    /** 当前会话的消息列表 */
    messageList: [] as Message[],
    /** 消息缓存：按 sessionId 缓存已加载的消息，避免重复请求 */
    messagesCache: {} as Record<string, Message[]>,
    /** 全局加载态 */
    loading: false as boolean,
    /** 当前待发送的附件列表 */
    attachedFiles: [] as AttachedFile[],
  }),

  getters: {
    /** 当前会话对象 */
    currentSession(state): Session | undefined {
      return state.sessionList.find(s => s.id === state.currentSessionId)
    },
  },

  actions: {
    // ================================================================
    // 初始化：拉取会话列表，选择第一个或创建新会话
    // ================================================================
    async init() {
      try {
        const sessions = await listSessions()
        this.sessionList = sessions

        if (sessions.length > 0) {
          // 有已有会话 → 切换到第一个（最新的排在最前）
          await this.switchSession(sessions[0]!.id)
        } else {
          // 没有会话 → 创建一个
          await this._createAndSwitch('新对话')
        }
      } catch {
        // 后端不可用时，本地降级创建一个临时会话
        console.warn('后端不可用，使用本地模式')
        this._localCreateSession()
      }
    },

    // ================================================================
    // 切换会话：从缓存或后端加载该会话的历史消息
    // ================================================================
    async switchSession(sessionId: string) {
      if (this.currentSessionId === sessionId) return

      this.currentSessionId = sessionId
      this.loading = true

      // 优先读缓存，没有则从后端拉取
      if (this.messagesCache[sessionId]) {
        this.messageList = this.messagesCache[sessionId]!
        this.loading = false
        return
      }

      try {
        const detail = await getSession(sessionId)
        const messages: Message[] = detail.messages.map(m => ({
          id: generateId(),
          content: m.content,
          role: m.role, // 'user' | 'assistant'
          time: '',
        }))
        this.messagesCache[sessionId] = messages
        this.messageList = messages
      } catch {
        // 加载失败，给空列表
        this.messageList = []
      } finally {
        this.loading = false
      }
    },

    // ================================================================
    // 新建会话
    // ================================================================
    async createNewSession(title: string = '新对话') {
      await this._createAndSwitch(title)
    },

    // ================================================================
    // 重命名会话
    // ================================================================
    async renameSession(sessionId: string, title: string) {
      const trimmed = title.trim()
      if (!trimmed) return

      // 先更新本地，让 UI 即时响应
      const session = this.sessionList.find(s => s.id === sessionId)
      if (session) {
        session.title = trimmed
        session.updated_at = new Date().toISOString()
      }

      // 再同步到后端
      try {
        await renameSession(sessionId, trimmed)
      } catch {
        // 后端不可用，本地已更新即可
        console.warn('重命名失败（后端不可用）')
      }
    },

    // ================================================================
    // 文件上传
    // ================================================================

    /** 上传文件，跟踪进度 */
    async uploadFile(file: File) {
      const af: AttachedFile = {
        id: '',
        name: file.name,
        size: file.size,
        status: 'uploading',
        progress: 0,
        _file: file,
      }
      this.attachedFiles.push(af)

      try {
        const result = await uploadFile(file, (pct) => {
          af.progress = pct
        })
        af.id = result.id
        af.status = 'done'
      } catch {
        af.status = 'error'
      }
    },

    /** 移除指定附件，有后端 ID 的同步通知后端取消缓存 */
    removeFile(index: number) {
      const file = this.attachedFiles[index]
      if (file && file.id) {
        // 已上传到后端的文件，通知后端删除
        deleteFile(file.id).catch(() => { /* 静默失败，本地已移除 */ })
      }
      this.attachedFiles.splice(index, 1)
    },

    /** 清空附件列表（仅本地清理，不通知后端 — 适用于发送后文件已被消息引用的情况） */
    clearFiles() {
      this.attachedFiles = []
    },

    // ================================================================
    // 删除会话
    // ================================================================
    async removeSession(sessionId: string) {
      try {
        await deleteSession(sessionId)
      } catch {
        console.warn('删除会话失败（后端不可用）')
      }

      // 从列表中移除
      this.sessionList = this.sessionList.filter(s => s.id !== sessionId)
      // 清理缓存
      delete this.messagesCache[sessionId]

      // 如果删的是当前会话，自动切到第一个
      if (sessionId === this.currentSessionId) {
        if (this.sessionList.length > 0) {
          await this.switchSession(this.sessionList[0]!.id)
        } else {
          // 没有剩余会话了，创建一个
          try {
            await this._createAndSwitch('新对话')
          } catch {
            this._localCreateSession()
          }
        }
      }
    },

    // ================================================================
    // 发送消息（核心：携带 sessionId 实现多轮对话）
    // ================================================================
    async sendUserMessage(content: string) {
      if (!content.trim()) return

      // 有文件正在上传中，不允许发送
      if (this.attachedFiles.some(f => f.status === 'uploading')) return

      // 1. 收集已上传完成的 fileIds
      const fileIds = this.attachedFiles
        .filter(f => f.status === 'done' && f.id)
        .map(f => f.id)

      // 2. 添加用户消息到界面
      const userMsg: Message = {
        id: generateId(),
        content,
        role: 'user',
        time: new Date().toLocaleTimeString(),
      }
      this.messageList.push(userMsg)
      this._cacheCurrentMessages()

      // 3. 调用后端，携带 sessionId 和 fileIds
      this.loading = true
      try {
        const res = await sendMessage(
          content,
          this.currentSessionId || undefined,
          fileIds.length > 0 ? fileIds : undefined,
        )

        // 如果后端返回了新的 sessionId（本地临时会话 → 后端真实 ID）
        if (res.sessionId && res.sessionId !== this.currentSessionId) {
          const oldId = this.currentSessionId
          this.currentSessionId = res.sessionId

          // 更新 sessionList 中对应会话的 ID
          const session = this.sessionList.find(s => s.id === oldId)
          if (session) {
            session.id = res.sessionId
          } else {
            // 后端自建会话，本地列表没有 → 刷新列表
            try {
              const sessions = await listSessions()
              this.sessionList = sessions
            } catch { /* ignore */ }
          }

          // 迁移缓存 key
          if (this.messagesCache[oldId]) {
            this.messagesCache[res.sessionId] = this.messagesCache[oldId]!
            delete this.messagesCache[oldId]
          }
        }

        // 3. 添加 AI 回复
        const aiMsg: Message = {
          id: generateId(),
          content: res.reply,
          role: 'assistant',
          time: new Date().toLocaleTimeString(),
        }
        this.messageList.push(aiMsg)
        this._cacheCurrentMessages()

        // 更新当前会话的 message_count
        const cur = this.sessionList.find(s => s.id === this.currentSessionId)
        if (cur) cur.message_count = (cur.message_count || 0) + 2
      } catch {
        // 后端不可用时，本地模拟回复
        const aiMsg: Message = {
          id: generateId(),
          content: 'AI 服务异常，请稍后重试',
          role: 'assistant',
          time: new Date().toLocaleTimeString(),
        }
        this.messageList.push(aiMsg)
        this._cacheCurrentMessages()
      } finally {
        this.loading = false
        this.clearFiles()
      }
    },

    // ================================================================
    // 清空当前会话消息（仅本地清空页面，不影响后端历史）
    // ================================================================
    clearCurrentChat() {
      this.messageList = []
      delete this.messagesCache[this.currentSessionId]
    },

    // ================================================================
    // 内部方法
    // ================================================================

    /** 通过后端 API 创建会话并切换过去（失败则本地降级） */
    async _createAndSwitch(title: string) {
      try {
        const detail = await createSession(title)
        const session: Session = {
          id: detail.id,
          title: detail.title,
          created_at: detail.created_at,
          updated_at: detail.updated_at,
          message_count: 0,
        }
        this.sessionList.unshift(session)
        this.currentSessionId = session.id
        this.messageList = []
      } catch {
        // 后端不可用，本地创建
        console.warn('创建会话失败（后端不可用），使用本地模式')
        this._localCreateSession()
      }
    },

    /** 本地降级：不依赖后端创建会话 */
    _localCreateSession() {
      const session: Session = {
        id: generateId(),
        title: '新对话（离线）',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        message_count: 0,
      }
      this.sessionList.unshift(session)
      this.currentSessionId = session.id
      this.messageList = []
    },

    /** 将当前消息列表写入缓存 */
    _cacheCurrentMessages() {
      if (this.currentSessionId) {
        this.messagesCache[this.currentSessionId] = [...this.messageList]
      }
    },
  },
})
