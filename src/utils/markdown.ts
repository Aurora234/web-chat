import { marked } from 'marked'
import hljs from 'highlight.js'

// 配置 marked
marked.setOptions({
  gfm: true,        // GitHub Flavored Markdown（表格、任务列表等）
  breaks: true,     // 换行符转 <br>
})

// 自定义渲染器：代码块语法高亮
const renderer = new marked.Renderer()

renderer.code = function ({ text, lang }: { text: string; lang?: string }) {
  const language = lang && hljs.getLanguage(lang) ? lang : 'plaintext'
  try {
    const highlighted = hljs.highlight(text, { language }).value
    return `<pre><code class="hljs language-${language}">${highlighted}</code></pre>`
  } catch {
    // 降级：不高亮
    return `<pre><code>${text}</code></pre>`
  }
}

marked.use({ renderer })

/**
 * 将 Markdown 文本渲染为 HTML
 */
export function renderMarkdown(text: string): string {
  if (!text) return ''
  try {
    return marked.parse(text) as string
  } catch {
    // 解析失败时原样返回纯文本
    return text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }
}
