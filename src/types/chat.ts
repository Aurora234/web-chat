// 单条消息（前端展示用）
export interface Message {
  id: string
  content: string
  role: 'user' | 'assistant'
  time: string
  loading?: boolean
}

// 会话摘要（对应后端 SessionMeta）
export interface Session {
  id: string
  title: string
  created_at: string
  updated_at: string
  message_count: number
}
