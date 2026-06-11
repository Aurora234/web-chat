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

// 文件附件（前端上传状态跟踪）
export interface AttachedFile {
  id: string          // 后端返回的 fileId（上传中为空字符串）
  name: string        // 原始文件名
  size: number        // 字节数
  status: 'uploading' | 'done' | 'error'
  progress: number    // 0–100
  _file?: File        // 保留原始 File 对象用于重试
}
