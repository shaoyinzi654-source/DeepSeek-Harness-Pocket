import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  Activity, Archive, ArrowDownToLine, ArrowLeft, Bot, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Clipboard, Code2, Copy, Cpu, Ellipsis, FileText, FolderOpen,
  Fish, History, ImagePlus, KeyRound, Layers3, LayoutDashboard, Menu, MessageSquarePlus, MoreHorizontal,
  Paperclip, Play, Plus, RefreshCw, RotateCcw, Search, Send, Settings2, ShieldCheck, SlidersHorizontal,
  Sparkles, Square, Terminal, Trash2, UploadCloud, User, Wrench, X, Zap, Eye, EyeOff,
} from 'lucide-react'

type Role = 'user' | 'assistant' | 'system'
type Message = { id: string; role: Role; content: string; time: string; status?: 'streaming' | 'done' }
type Session = { id: string; title: string; preview: string; time: string; pinned?: boolean; messages: Message[] }
type ReasoningEffort = 'off' | 'high' | 'max'
type HarnessSettings = { model: string; thinking: 'enabled' | 'disabled'; reasoningEffort: ReasoningEffort; temperature: number; maxTokens: number; systemPrompt: string; tools: { search: boolean; code: boolean; vision: boolean } }
type ProviderSettings = { apiKey: string; baseUrl: string; autoRefresh: boolean; refreshMinutes: number }
type BalanceInfo = { currency: string; total_balance: string | number; granted_balance?: string | number; topped_up_balance?: string | number }
type WorkspaceFolder = { name: string; fileCount: number; relativePaths: string[] }

const now = () => new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
const id = () => Math.random().toString(36).slice(2, 9)

const starterMessages: Message[] = [
]

const initialSessions: Session[] = [
  { id: 'current', title: '移动端产品方案讨论', preview: '还没有消息', time: '刚刚', pinned: true, messages: starterMessages },
  { id: 'research', title: '竞品调研助手', preview: '整理一下 AI Agent 产品的核心差异...', time: '昨天', messages: [{ id: 'r1', role: 'user', time: '昨天', content: '整理一下 AI Agent 产品的核心差异' }, { id: 'r2', role: 'assistant', time: '昨天', status: 'done', content: '我会从任务编排、工具调用、记忆与评估四个维度整理。' }] },
  { id: 'code', title: '代码审查工作区', preview: '请检查这段 TypeScript 的边界情况', time: '周一', messages: [{ id: 'c1', role: 'user', time: '周一', content: '请检查这段 TypeScript 的边界情况' }, { id: 'c2', role: 'assistant', time: '周一', status: 'done', content: '可以，请把代码贴上来，我会给出具体的风险位置和修复建议。' }] },
]

const templates = [
  { label: '分析文本', text: '请分析下面的内容，提炼核心观点、证据和潜在风险：\n\n' },
  { label: '写作助手', text: '请帮我优化下面这段文字，保留原意，让表达更清晰专业：\n\n' },
  { label: '代码审查', text: '请审查下面的代码，重点关注正确性、安全性和可维护性：\n\n```ts\n' },
]

const officialModels = [
  { id: 'deepseek-v4-flash', name: 'DeepSeek-V4-Flash', description: '快速模型 · 1M context' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro', description: '高能力模型 · 1M context' },
] as const

const defaultSettings: HarnessSettings = {
  model: 'deepseek-v4-flash',
  thinking: 'enabled',
  reasoningEffort: 'high',
  temperature: 0.7,
  maxTokens: 256000,
  systemPrompt: '你是一个严谨、清晰、乐于助人的 AI 助手。',
  tools: { search: true, code: false, vision: true },
}

const defaultProviderSettings: ProviderSettings = {
  apiKey: '',
  baseUrl: 'https://api.deepseek.com',
  autoRefresh: false,
  refreshMinutes: 10,
}

const SESSION_STORAGE_KEY = 'ds-harness-sessions-v2'

const readSessions = (): Session[] => {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || 'null')
    if (!Array.isArray(value)) return initialSessions
    const valid = value.filter((item): item is Session => Boolean(item && typeof item.id === 'string' && typeof item.title === 'string' && Array.isArray(item.messages)))
    return valid.length ? valid : initialSessions
  } catch {
    return initialSessions
  }
}

const readSettings = (): HarnessSettings => {
  try {
    const value = JSON.parse(localStorage.getItem('ds-harness-settings') || 'null') as Partial<HarnessSettings> | null
    const storedModel = typeof value?.model === 'string' ? value.model : defaultSettings.model
    const model = officialModels.some((item) => item.id === storedModel) ? storedModel : defaultSettings.model
    return {
      model,
      thinking: value?.thinking === 'disabled' ? 'disabled' : defaultSettings.thinking,
      reasoningEffort: value?.reasoningEffort === 'off' || value?.reasoningEffort === 'max' ? value.reasoningEffort : defaultSettings.reasoningEffort,
      temperature: typeof value?.temperature === 'number' ? value.temperature : defaultSettings.temperature,
      maxTokens: typeof value?.maxTokens === 'number' ? value.maxTokens : defaultSettings.maxTokens,
      systemPrompt: typeof value?.systemPrompt === 'string' ? value.systemPrompt : defaultSettings.systemPrompt,
      tools: { ...defaultSettings.tools, ...(value?.tools || {}) },
    }
  } catch {
    return defaultSettings
  }
}

const readProviderSettings = (): ProviderSettings => {
  try {
    const value = JSON.parse(localStorage.getItem('ds-harness-provider') || 'null') as Partial<ProviderSettings> | null
    const storedBaseUrl = typeof value?.baseUrl === 'string' && value.baseUrl && value.baseUrl !== '/api/deepseek' ? value.baseUrl : defaultProviderSettings.baseUrl
    return {
      apiKey: typeof value?.apiKey === 'string' ? value.apiKey : defaultProviderSettings.apiKey,
      baseUrl: storedBaseUrl,
      autoRefresh: typeof value?.autoRefresh === 'boolean' ? value.autoRefresh : defaultProviderSettings.autoRefresh,
      refreshMinutes: typeof value?.refreshMinutes === 'number' ? value.refreshMinutes : defaultProviderSettings.refreshMinutes,
    }
  } catch {
    return defaultProviderSettings
  }
}

const requestBaseUrl = (baseUrl: string) => {
  const normalized = baseUrl.replace(/\/$/, '')
  if (normalized === 'https://api.deepseek.com') return Capacitor.isNativePlatform() ? normalized : '/api/deepseek'
  return normalized
}

const fetchDeepSeekBalance = async (baseUrl: string, apiKey: string, signal?: AbortSignal): Promise<{ available: boolean; balances: BalanceInfo[] }> => {
  const endpoint = `${requestBaseUrl(baseUrl)}/user/balance`
  const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${apiKey.trim()}`, Accept: 'application/json' }, signal })
  if (!response.ok) {
    let detail = ''
    try {
      const body = await response.json() as { error?: { message?: string }; message?: string }
      detail = body.error?.message || body.message || ''
    } catch { /* the server may return an empty or non-JSON error */ }
    throw new Error(detail || `请求失败（${response.status}）`)
  }
  const data = await response.json() as { is_available?: boolean; balance_infos?: BalanceInfo[] }
  if (!Array.isArray(data.balance_infos)) throw new Error('返回数据中没有 balance_infos')
  return { available: data.is_available !== false, balances: data.balance_infos }
}

type DirectoryNode = { kind: 'file' | 'directory'; name: string; values?: () => AsyncIterable<DirectoryNode> }

const collectDirectoryPaths = async (root: DirectoryNode): Promise<string[]> => {
  const paths: string[] = []
  const visit = async (node: DirectoryNode, parent: string) => {
    const path = parent ? `${parent}/${node.name}` : node.name
    if (node.kind === 'file') { paths.push(path); return }
    if (!node.values) return
    for await (const child of node.values()) await visit(child, path)
  }
  await visit(root, '')
  return paths
}

const writeStorage = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* local storage may be unavailable in private browsing */ }
}

function App() {
  const [sessions, setSessions] = useState<Session[]>(readSessions)
  const [activeId, setActiveId] = useState(() => readSessions()[0]?.id || 'current')
  const [mobilePanel, setMobilePanel] = useState<'sessions' | 'settings' | null>(null)
  const [activeNav, setActiveNav] = useState('workspace')
  const [prompt, setPrompt] = useState('')
  const [isRunning, setIsRunning] = useState(false)
  const [showSystem, setShowSystem] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [showModelMenu, setShowModelMenu] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [sessionSearch, setSessionSearch] = useState('')
  const [attached, setAttached] = useState<string[]>([])
  const [toast, setToast] = useState('')
  const [workspaceFolder, setWorkspaceFolder] = useState<WorkspaceFolder | null>(null)
  const providerRef = useRef<ProviderSettings | null>(null)
  if (!providerRef.current) providerRef.current = readProviderSettings()
  const [apiKey, setApiKey] = useState(providerRef.current.apiKey)
  const [baseUrl, setBaseUrl] = useState(providerRef.current.baseUrl)
  const [autoRefresh, setAutoRefresh] = useState(providerRef.current.autoRefresh)
  const [refreshMinutes, setRefreshMinutes] = useState(providerRef.current.refreshMinutes)
  const [showApiKey, setShowApiKey] = useState(false)
  const [balanceState, setBalanceState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [balanceAvailable, setBalanceAvailable] = useState<boolean | null>(null)
  const [balances, setBalances] = useState<BalanceInfo[]>([])
  const [balanceError, setBalanceError] = useState('')
  const [balanceUpdatedAt, setBalanceUpdatedAt] = useState('')
  const storedSettings = useRef<HarnessSettings | null>(null)
  if (!storedSettings.current) storedSettings.current = readSettings()
  const [systemPrompt, setSystemPrompt] = useState(storedSettings.current.systemPrompt)
  const [model, setModel] = useState(storedSettings.current.model)
  const [thinking, setThinking] = useState(storedSettings.current.thinking)
  const [reasoningEffort, setReasoningEffort] = useState(storedSettings.current.reasoningEffort)
  const [temperature, setTemperature] = useState(storedSettings.current.temperature)
  const [maxTokens, setMaxTokens] = useState(storedSettings.current.maxTokens)
  const [tools, setTools] = useState(storedSettings.current.tools)
  const fileRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const streamTimerRef = useRef<number | null>(null)
  const requestAbortRef = useRef<AbortController | null>(null)
  const active = sessions.find((session) => session.id === activeId) || sessions[0]

  useEffect(() => { writeStorage(SESSION_STORAGE_KEY, sessions) }, [sessions])
  useEffect(() => { writeStorage('ds-harness-settings', { model, thinking, reasoningEffort, temperature, maxTokens, systemPrompt, tools }) }, [model, thinking, reasoningEffort, temperature, maxTokens, systemPrompt, tools])
  useEffect(() => { writeStorage('ds-harness-provider', { apiKey, baseUrl, autoRefresh, refreshMinutes }) }, [apiKey, baseUrl, autoRefresh, refreshMinutes])
  useEffect(() => { if (toast) { const timer = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(timer) } }, [toast])
  useEffect(() => {
    document.body.classList.toggle('panel-open', mobilePanel !== null)
    return () => document.body.classList.remove('panel-open')
  }, [mobilePanel])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setShowMore(false); setShowModelMenu(false); setShowTemplates(false); setShowLogs(false); setMobilePanel(null); setRenameOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  useEffect(() => () => { if (streamTimerRef.current) window.clearInterval(streamTimerRef.current) }, [])

  const refreshBalance = async () => {
    if (!apiKey.trim()) {
      setBalanceState('error'); setBalanceError('请先填写 DeepSeek API Key'); setBalances([]); return
    }
    setBalanceState('loading'); setBalanceError('')
    try {
      const result = await fetchDeepSeekBalance(baseUrl, apiKey)
      setBalances(result.balances); setBalanceAvailable(result.available); setBalanceUpdatedAt(now()); setBalanceState('success')
    } catch (error) {
      const message = error instanceof TypeError
        ? '浏览器无法访问该地址，可能是 CORS、网络或 Base URL 配置问题'
        : error instanceof Error ? error.message : '余额请求失败'
      setBalanceState('error'); setBalanceError(message); setBalances([])
    }
  }

  useEffect(() => {
    if (!autoRefresh || !apiKey.trim()) return
    const timer = window.setInterval(() => { void refreshBalance() }, Math.max(1, refreshMinutes) * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [autoRefresh, apiKey, baseUrl, refreshMinutes])

  const updateActive = (updater: (session: Session) => Session) => setSessions((items) => items.map((session) => session.id === activeId ? updater(session) : session))
  const addSession = () => {
    if (isRunning) stopRun()
    const newSession: Session = { id: id(), title: '新建工作区', preview: '还没有消息', time: '刚刚', messages: [] }
    setSessions((items) => [newSession, ...items]); setActiveId(newSession.id); setActiveNav('workspace'); setMobilePanel(null)
  }
  const deleteSession = () => {
    if (sessions.length === 1) return setToast('至少保留一个工作区')
    const next = sessions.filter((session) => session.id !== activeId)
    setSessions(next); setActiveId(next[0].id); setToast('工作区已删除')
  }
  const renameSession = () => { setRenameValue(active.title); setRenameOpen(true); setShowMore(false) }
  const confirmRename = (event: FormEvent) => {
    event.preventDefault()
    const nextTitle = renameValue.trim()
    if (!nextTitle) return
    updateActive((session) => ({ ...session, title: nextTitle })); setRenameOpen(false); setToast('工作区已重命名')
  }
  const duplicateSession = () => {
    const copied: Session = { ...active, id: id(), title: `${active.title} 副本`, time: '刚刚', messages: active.messages.map((message) => ({ ...message, id: id() })) }
    setSessions((items) => [copied, ...items]); setActiveId(copied.id); setShowMore(false); setToast('已复制工作区')
  }
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const imported = JSON.parse(await file.text()) as Session | Session[]
      const items = Array.isArray(imported) ? imported : [imported]
      const valid = items.filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string' && Array.isArray(item.messages)).map((item) => ({
        ...item,
        preview: typeof item.preview === 'string' ? item.preview : '还没有消息',
        time: '刚刚',
        messages: item.messages.filter((message): message is Message => Boolean(message && ['user', 'assistant', 'system'].includes(message.role) && typeof message.content === 'string')),
      }))
      if (!valid.length) throw new Error('invalid')
      setSessions((current) => [...valid.map((item) => ({ ...item, id: `${item.id}-${id()}` })), ...current]); setToast(`已导入 ${valid.length} 个工作区`)
    } catch { setToast('导入失败：请选择 Harness 会话 JSON') }
    event.target.value = ''
  }
  const copyText = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
      else {
        const input = document.createElement('textarea'); input.value = text; input.style.position = 'fixed'; input.style.opacity = '0'; document.body.appendChild(input); input.select(); document.execCommand('copy'); input.remove()
      }
      setToast('已复制到剪贴板')
    } catch { setToast('复制失败，请手动选择文本') }
  }
  const exportSession = (format: 'json' | 'markdown' = 'json') => {
    const isMarkdown = format === 'markdown'
    const body = active.messages.map((message) => `### ${message.role === 'user' ? '你' : 'DeepSeek'} · ${message.time}\n\n${message.content}`).join('\n\n')
    const content = isMarkdown ? `# ${active.title}\n\n${body}` : JSON.stringify(active, null, 2)
    const blob = new Blob([content], { type: isMarkdown ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${active.title || 'harness-session'}.${isMarkdown ? 'md' : 'json'}`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 0); setToast(isMarkdown ? 'Markdown 已导出' : '会话 JSON 已导出')
  }
  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const names = Array.from(event.target.files || []).map((file) => file.name)
    if (names.length) { setAttached((items) => [...items, ...names]); setToast(`已添加 ${names.length} 个文件`) }
    event.target.value = ''
  }
  const handleFolder = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    const relativePaths = files.map((file) => file.webkitRelativePath || file.name)
    if (!files.length) return
    if (!files.some((file) => file.webkitRelativePath)) {
      setToast('当前浏览器不支持文件夹选择，请使用 Chrome、Edge 或系统文件夹选择器')
      event.target.value = ''
      return
    }
    const name = relativePaths[0]?.split('/')[0] || files[0].name
    setWorkspaceFolder({ name, fileCount: files.length, relativePaths })
    setToast(`已连接文件夹：${name}（${files.length} 个文件）`)
    event.target.value = ''
  }
  const pickFolder = async () => {
    const picker = (window as Window & { showDirectoryPicker?: () => Promise<DirectoryNode> }).showDirectoryPicker
    if (picker) {
      try {
        const root = await picker()
        const relativePaths = await collectDirectoryPaths(root)
        setWorkspaceFolder({ name: root.name, fileCount: relativePaths.length, relativePaths })
        setToast(`已连接文件夹：${root.name}（${relativePaths.length} 个文件）`)
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setToast('无法读取该文件夹，请检查浏览器权限')
      }
      return
    }
    folderRef.current?.click()
  }

  const streamDeepSeek = async (assistantId: string, context: Message[], sentAttachments: string[]) => {
    const controller = new AbortController()
    requestAbortRef.current = controller
    try {
      const endpoint = `${requestBaseUrl(baseUrl)}/chat/completions`
      const apiMessages = [
        ...(systemPrompt.trim() ? [{ role: 'system', content: systemPrompt.trim() }] : []),
        ...context.map((message) => ({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content })),
      ]
      if (sentAttachments.length) {
        const last = apiMessages[apiMessages.length - 1]
        if (last?.role === 'user') last.content += `\n\n附件文件名：${sentAttachments.join('、')}`
      }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey.trim()}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ model, messages: apiMessages, temperature, max_tokens: maxTokens, stream: true, stream_options: { include_usage: true }, thinking: { type: thinking }, ...(thinking === 'enabled' && reasoningEffort !== 'off' ? { reasoning_effort: reasoningEffort } : {}) }),
        signal: controller.signal,
      })
      if (!response.ok) {
        let detail = ''
        try {
          const body = await response.json() as { error?: { message?: string }; message?: string }
          detail = body.error?.message || body.message || ''
        } catch { /* the server may return an empty or non-JSON error */ }
        throw new Error(detail || `请求失败（${response.status}）`)
      }
      if (!response.body) throw new Error('浏览器未返回流式响应，请检查网络或 CORS 设置')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let finished = false
      let responseText = ''
      while (!finished) {
        const chunk = await reader.read()
        buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done })
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (!line.startsWith('data:')) continue
          const data = line.slice(5).trim()
          if (data === '[DONE]') { finished = true; break }
          try {
            const packet = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> }
            const delta = packet.choices?.[0]?.delta?.content
            if (delta) {
              responseText += delta
              updateActive((session) => ({ ...session, preview: responseText, messages: session.messages.map((message) => message.id === assistantId ? { ...message, content: responseText } : message) }))
            }
          } catch { /* ignore keep-alive lines and partial packets */ }
        }
        if (chunk.done) break
      }
      if (!responseText.trim()) throw new Error('API 返回为空，请检查模型、请求格式或接口兼容性')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      const message = error instanceof TypeError
        ? '浏览器无法访问 DeepSeek API，可能是 CORS、网络或 Base URL 配置问题'
        : error instanceof Error ? error.message : '运行失败'
      updateActive((session) => ({ ...session, preview: message, messages: session.messages.map((item) => item.id === assistantId ? { ...item, content: `运行失败：${message}` } : item) }))
      setToast('DeepSeek API 请求失败')
    } finally {
      requestAbortRef.current = null
      setIsRunning(false)
      updateActive((session) => ({ ...session, messages: session.messages.map((message) => message.id === assistantId ? { ...message, status: 'done' } : message) }))
    }
  }

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (!prompt.trim() || isRunning) return
    const userText = prompt.trim(); const userMessage: Message = { id: id(), role: 'user', content: userText, time: now(), status: 'done' }
    const assistantId = id(); const assistantMessage: Message = { id: assistantId, role: 'assistant', content: '', time: now(), status: 'streaming' }
    updateActive((session) => ({ ...session, title: session.messages.length ? session.title : userText.slice(0, 24), preview: userText, time: '刚刚', messages: [...session.messages, userMessage, assistantMessage] }))
    setPrompt(''); setIsRunning(true); setShowTemplates(false)
    const sentAttachments = [...attached]
    setAttached([])
    const context = [...active.messages, userMessage]
    if (apiKey.trim()) { void streamDeepSeek(assistantId, context, sentAttachments); return }
    const enabledTools = Object.entries(tools).filter(([, enabled]) => enabled).map(([name]) => ({ search: '联网搜索', code: '代码解释器', vision: '视觉理解' })[name]).join('、')
    const response = `本地预览已收到你的任务：${userText}\n\n当前未配置 API Key，因此使用 Harness 本地预览。当前模型配置为 ${model}，温度 ${temperature.toFixed(1)}，最大输出 ${maxTokens.toLocaleString()} tokens。系统提示词已应用：${systemPrompt}\n\n${enabledTools ? `已启用工具：${enabledTools}。` : '当前未启用额外工具。'}${sentAttachments.length ? `\n\n已读取附件：${sentAttachments.join('、')}` : ''}`
    let index = 0
    const timer = window.setInterval(() => {
      index += Math.max(2, Math.ceil(response.length / 38))
      updateActive((session) => ({ ...session, preview: response.slice(0, index), messages: session.messages.map((message) => message.id === assistantId ? { ...message, content: response.slice(0, index) } : message) }))
      if (index >= response.length) { window.clearInterval(timer); streamTimerRef.current = null; setIsRunning(false); updateActive((session) => ({ ...session, messages: session.messages.map((message) => message.id === assistantId ? { ...message, status: 'done' } : message) })) }
    }, 45)
    streamTimerRef.current = timer
  }
  const stopRun = () => { if (streamTimerRef.current) window.clearInterval(streamTimerRef.current); streamTimerRef.current = null; requestAbortRef.current?.abort(); requestAbortRef.current = null; setIsRunning(false); updateActive((session) => ({ ...session, messages: session.messages.map((message) => message.status === 'streaming' ? { ...message, status: 'done', content: `${message.content}\n\n[已停止]` } : message) })); setToast('已停止生成') }
  const clearMessages = () => { updateActive((session) => ({ ...session, preview: '还没有消息', messages: [] })); setToast('对话已清空') }
  const selectTemplate = (text: string) => { setPrompt(text); setShowTemplates(false); requestAnimationFrame(() => textareaRef.current?.focus()) }
  const totalTokens = useMemo(() => active.messages.reduce((sum, item) => sum + item.content.length, 0), [active.messages])
  const visibleSessions = sessions.filter((session) => `${session.title} ${session.preview}`.toLowerCase().includes(sessionSearch.toLowerCase()))

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Sparkles size={17} /></div><span>DeepSeek <b>Harness</b></span></div>
        <div className="topbar-center"><span className="status-dot" /> 本地工作区 <span className="slash">/</span> {active.title}</div>
        <div className="topbar-actions"><button className="icon-button mobile-only" aria-label="打开工作区" onClick={() => setMobilePanel('sessions')}><Menu size={19} /></button><button className="icon-button" aria-label="帮助" onClick={() => setToast('Harness：用工作区配置和验证模型行为')}><CircleHelp size={18} /></button><button className="avatar" aria-label="账户">B</button></div>
      </header>

      <div className="app-body">
        <aside className={`session-sidebar ${mobilePanel === 'sessions' ? 'mobile-open' : ''}`}>
          <div className="sidebar-brand"><div className="sidebar-brand-mark"><Fish size={20} strokeWidth={1.8} /></div><strong>DeepSeek Harness</strong><button className="icon-button" aria-label="收起工作区" onClick={() => setMobilePanel(null)}><ChevronLeft size={17} /></button></div>
          <div className="sidebar-heading"><div><span className="eyebrow">WORKSPACE</span><h2>工作区</h2></div><button className="icon-button" aria-label="关闭工作区" onClick={() => setMobilePanel(null)}><X size={18} /></button></div>
          <button className="new-session" onClick={addSession}><MessageSquarePlus size={17} /> 新建工作区 <span>⌘K</span></button>
          <label className="search-box"><Search size={16} /><input value={sessionSearch} onChange={(event) => setSessionSearch(event.target.value)} placeholder="搜索会话" /><kbd>/</kbd></label>
          <div className="session-list">
            <div className="list-label">最近使用</div>
            {visibleSessions.length ? visibleSessions.map((session) => <button key={session.id} className={`session-item ${session.id === activeId ? 'selected' : ''}`} onClick={() => { if (isRunning) stopRun(); setActiveId(session.id); setActiveNav('workspace'); setMobilePanel(null) }}><div className="session-icon"><MessageSquarePlus size={15} /></div><div className="session-copy"><strong>{session.title}</strong><span>{session.preview}</span></div><time>{session.time}</time></button>) : <div className="no-results">没有匹配的工作区</div>}
          </div>
          <div className="sidebar-bottom"><button onClick={() => void pickFolder()}><FolderOpen size={16} /> {workspaceFolder ? '更换文件夹' : '选择文件夹'}</button><input ref={folderRef} type="file" hidden onChange={handleFolder} {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)} /><button onClick={() => importRef.current?.click()}><UploadCloud size={16} /> 导入会话</button><input ref={importRef} type="file" accept="application/json,.json" hidden onChange={handleImport} /><button onClick={() => exportSession()}><ArrowDownToLine size={16} /> 导出当前</button><div className="storage"><span><span className="status-dot" /> {workspaceFolder ? workspaceFolder.name : '本地存储'}</span><small>{workspaceFolder ? `${workspaceFolder.fileCount} 个文件` : `${sessions.length} 个工作区`}</small></div></div>
        </aside>

        <main className="main-panel">
          <div className="workspace-header"><button className="icon-button mobile-only" aria-label="打开工作区" onClick={() => setMobilePanel('sessions')}><ChevronLeft size={20} /></button><div className="workspace-title"><span className="workspace-crumb">DeepSeek Harness</span><span className="workspace-separator">/</span><h1>{active.title}</h1></div><div className="workspace-actions"><button className="soft-button" aria-label="导出当前会话" onClick={() => exportSession()}><ArrowDownToLine size={16} /> <span>导出</span></button><button className="icon-button" aria-label="更多操作" onClick={() => setShowMore((value) => !value)}><MoreHorizontal size={19} /></button>{showMore && <div className="more-menu"><button onClick={() => { setShowConfig((value) => !value); setShowMore(false) }}><SlidersHorizontal size={14} />运行配置</button><button onClick={renameSession}><Settings2 size={14} />重命名</button><button onClick={duplicateSession}><Copy size={14} />复制工作区</button><button onClick={() => exportSession('markdown')}><FileText size={14} />导出 Markdown</button><button onClick={() => { clearMessages(); setShowMore(false) }}><Trash2 size={14} />清空消息</button><button className="danger" onClick={() => { deleteSession(); setShowMore(false) }}><Trash2 size={14} />删除工作区</button></div>}</div></div>
          <div className="mobile-tabs"><button className={activeNav === 'workspace' ? 'active' : ''} onClick={() => setActiveNav('workspace')}><MessageSquarePlus size={16} />运行</button><button className={activeNav === 'activity' ? 'active' : ''} onClick={() => { setActiveNav('activity'); setShowLogs(true) }}><Activity size={16} />日志 <span className="nav-count">3</span></button><button className={activeNav === 'settings' ? 'active' : ''} onClick={() => { setActiveNav('settings'); setMobilePanel('settings') }}><SlidersHorizontal size={16} />配置</button></div>
          <div className={`content-grid ${showConfig ? 'config-open' : ''}`}>
            <section className="chat-column">
              <div className="run-strip"><div><span className="live-indicator"><span /> READY</span><span className="run-meta">· 运行 ID ds-{active.id.slice(0, 5)} · {totalTokens ? `${totalTokens} 字符` : '等待输入'}</span></div><button className="run-log-button" onClick={() => setShowLogs((value) => !value)}><Activity size={15} /> 运行日志 <span className="log-count">3</span></button></div>
              <div className="messages" aria-live="polite">
                {active.messages.length === 0 ? <EmptyState workspace={workspaceFolder?.name || active.title} onFolder={() => void pickFolder()} onTemplate={() => setShowTemplates(true)} /> : active.messages.map((message) => <MessageBubble key={message.id} message={message} onCopy={copyText} />)}
                {isRunning && <div className="typing-line"><span className="typing-dots"><i /><i /><i /></span> DeepSeek 正在生成 <button onClick={stopRun}><Square size={13} fill="currentColor" />停止</button></div>}
              </div>
              <div className="composer-wrap">
                {attached.length > 0 && <div className="attachment-row">{attached.map((file, index) => <span className="attachment" key={`${file}-${index}`}><FileText size={14} />{file}<button onClick={() => setAttached((items) => items.filter((_, itemIndex) => itemIndex !== index))} aria-label={`移除 ${file}`}><X size={12} /></button></span>)}</div>}
                <form className="composer" onSubmit={submit}><textarea ref={textareaRef} value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit() } }} placeholder="输入任务，按 Enter 运行..." rows={3} /><div className="composer-footer"><div className="composer-tools"><button type="button" className="icon-button" aria-label="添加附件" onClick={() => fileRef.current?.click()}><Paperclip size={17} /></button><input ref={fileRef} type="file" multiple hidden onChange={handleFile} /><button type="button" className={`tool-button ${showTemplates ? 'active' : ''}`} onClick={() => setShowTemplates((value) => !value)}><Zap size={15} />提示词</button><span className="composer-hint">Shift + Enter 换行</span></div><button type={isRunning ? 'button' : 'submit'} className={`send-button ${isRunning ? 'stop' : ''}`} onClick={isRunning ? stopRun : undefined} aria-label={isRunning ? '停止生成' : '运行任务'}>{isRunning ? <Square size={17} fill="currentColor" /> : <Send size={17} />}</button></div></form>
                {showTemplates && <div className="template-menu"><div className="menu-heading">提示词模板 <button onClick={() => setShowTemplates(false)} aria-label="关闭"><X size={15} /></button></div>{templates.map((template) => <button key={template.label} onClick={() => selectTemplate(template.text)}><FileText size={15} /><span>{template.label}</span><ChevronRight size={14} /></button>)}</div>}
              </div>
              <div className="disclaimer">Harness 结果由模型生成，请核验重要信息。</div>
            </section>
            <aside className={`config-panel ${showConfig ? 'desktop-open' : ''} ${mobilePanel === 'settings' ? 'mobile-open' : ''}`}>
              <div className="config-heading"><div><span className="eyebrow">RUN CONFIGURATION</span><h2>运行配置</h2></div><button className="icon-button mobile-only" aria-label="关闭配置" onClick={() => setMobilePanel(null)}><X size={18} /></button></div>
              <div className="config-scroll">
                <div className="config-section api-section"><div className="section-label"><span>API 账户与余额</span><span className={`balance-state ${balanceState}`}>{balanceState === 'loading' ? '查询中' : balanceState === 'success' ? '已连接' : balanceState === 'error' ? '需检查' : '未连接'}</span></div><label className="field-label">API Key<div className="secret-field"><KeyRound size={15} /><input aria-label="DeepSeek API Key" type={showApiKey ? 'text' : 'password'} value={apiKey} onChange={(event) => { setApiKey(event.target.value); setBalanceState('idle'); setBalanceError('') }} placeholder="sk-..." autoComplete="off" /><button type="button" aria-label={showApiKey ? '隐藏 API Key' : '显示 API Key'} onClick={() => setShowApiKey((value) => !value)}>{showApiKey ? <EyeOff size={15} /> : <Eye size={15} />}</button></div></label><label className="field-label">API 地址<input className="text-field" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} spellCheck={false} /></label><div className="api-actions"><button className="primary-small" type="button" onClick={() => void refreshBalance()} disabled={balanceState === 'loading'}><RefreshCw size={14} className={balanceState === 'loading' ? 'spin' : ''} />刷新余额</button>{apiKey && <button className="link-button" type="button" onClick={() => { setApiKey(''); setBalances([]); setBalanceState('idle'); setBalanceError(''); setBalanceUpdatedAt('') }}>清除 Key</button>}</div>{balanceState === 'success' && <div className="balance-card"><div className="balance-card-head"><span>{balanceAvailable ? '账户可用' : '账户不可用'}</span><small>{balanceUpdatedAt} 更新</small></div>{balances.map((balance, index) => <div className="balance-row" key={`${balance.currency}-${index}`}><strong>{String(balance.total_balance)} <small>{balance.currency}</small></strong><span>赠送 {balance.granted_balance ?? '-'} · 充值 {balance.topped_up_balance ?? '-'}</span></div>)}</div>}{balanceState === 'error' && <p className="field-error">{balanceError}</p>}{balanceState === 'idle' && <p className="field-hint">Key 仅保存在本机。默认地址会通过同源代理调用 DeepSeek 官方接口。</p>}<label className="tool-toggle compact-toggle"><span className="tool-icon"><RefreshCw size={15} /></span><span className="tool-label"><strong>自动刷新余额</strong><small>每 {refreshMinutes} 分钟检查一次</small></span><input type="checkbox" checked={autoRefresh} onChange={() => setAutoRefresh((value) => !value)} /><span className="switch" /></label><select className="interval-select" value={refreshMinutes} onChange={(event) => setRefreshMinutes(Number(event.target.value))}><option value={5}>5 分钟</option><option value={10}>10 分钟</option><option value={30}>30 分钟</option><option value={60}>60 分钟</option></select></div>
                <div className="config-section"><div className="section-label">模型 <button className="help-icon" onClick={() => setToast('模型 ID 按 DeepSeek 官方 adapter 原样发送')}><CircleHelp size={14} /></button></div><div className="model-select"><button onClick={() => setShowModelMenu((value) => !value)}><div className="model-symbol"><Bot size={18} /></div><span><strong>{officialModels.find((item) => item.id === model)?.name || model}</strong><small>1M context · deepseek-official</small></span><ChevronDown size={16} /></button>{showModelMenu && <div className="model-menu">{officialModels.map((item) => <button key={item.id} onClick={() => { setModel(item.id); setShowModelMenu(false) }}><span className={item.id === model ? 'selected-check' : ''}>{item.id === model ? <Check size={14} /> : null}</span><span><strong>{item.name}</strong><small>{item.id} · {item.description}</small></span></button>)}</div>}</div></div>
                <div className="config-section"><div className="section-label">思考模式 <span className="tool-active">官方 DeepSeek 协议</span></div><div className="segmented-control"><button className={thinking === 'enabled' ? 'active' : ''} onClick={() => setThinking('enabled')}>启用思考</button><button className={thinking === 'disabled' ? 'active' : ''} onClick={() => setThinking('disabled')}>关闭思考</button></div>{thinking === 'enabled' && <label className="field-label reasoning-field">推理强度<select className="interval-select" value={reasoningEffort} onChange={(event) => setReasoningEffort(event.target.value as ReasoningEffort)}><option value="high">High</option><option value="max">Max</option><option value="off">Off</option></select></label>}</div>
                <div className="config-section"><div className="section-label">系统提示词 <button className="collapse-button" onClick={() => setShowSystem((value) => !value)}>{showSystem ? '收起' : '编辑'} <ChevronDown size={14} className={showSystem ? 'rotated' : ''} /></button></div>{showSystem && <textarea className="system-textarea" value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} rows={4} />}{!showSystem && <button className="prompt-preview" onClick={() => setShowSystem(true)}>{systemPrompt}</button>}</div>
                <div className="config-section"><div className="section-label">参数</div><RangeField label="Temperature" value={temperature} min={0} max={1} step={0.1} display={temperature.toFixed(1)} onChange={setTemperature} /><RangeField label="Max tokens" value={maxTokens} min={1024} max={256000} step={1024} display={maxTokens.toLocaleString()} onChange={setMaxTokens} /></div>
                <div className="config-section"><div className="section-label">工具 <span className="tool-active">{Object.values(tools).filter(Boolean).length} 已启用</span></div><ToolToggle icon={<Search size={16} />} label="联网搜索" description="访问实时网页信息" checked={tools.search} onChange={() => setTools((value) => ({ ...value, search: !value.search }))} /><ToolToggle icon={<Code2 size={16} />} label="代码解释器" description="运行 Python 代码" checked={tools.code} onChange={() => setTools((value) => ({ ...value, code: !value.code }))} /><ToolToggle icon={<ImagePlus size={16} />} label="视觉理解" description="分析图片与文件" checked={tools.vision} onChange={() => setTools((value) => ({ ...value, vision: !value.vision }))} /></div>
                <div className="config-footer"><button className="reset-button" onClick={() => { setModel(defaultSettings.model); setThinking(defaultSettings.thinking); setReasoningEffort(defaultSettings.reasoningEffort); setSystemPrompt(defaultSettings.systemPrompt); setTemperature(defaultSettings.temperature); setMaxTokens(defaultSettings.maxTokens); setTools(defaultSettings.tools); setToast('配置已恢复默认值') }}><RotateCcw size={15} /> 恢复默认</button><span><ShieldCheck size={14} /> 配置仅保存在本地</span></div>
              </div>
            </aside>
          </div>
          {showLogs && <LogsPanel onClose={() => setShowLogs(false)} />}
        </main>
      </div>
      <nav className="bottom-nav"><button aria-label="工作区" className={activeNav === 'workspace' ? 'active' : ''} onClick={() => { setActiveNav('workspace'); setShowLogs(false); setMobilePanel(null) }}><LayoutDashboard size={18} /><span>工作区</span></button><button aria-label="活动" className={activeNav === 'activity' ? 'active' : ''} onClick={() => { setActiveNav('activity'); setMobilePanel(null); setShowLogs(true) }}><Activity size={18} /><span>活动</span><b>3</b></button><button aria-label="设置" className={activeNav === 'settings' ? 'active' : ''} onClick={() => { setActiveNav('settings'); setShowLogs(false); setMobilePanel('settings') }}><Settings2 size={18} /><span>设置</span></button></nav>
      {mobilePanel && <button className="mobile-overlay" aria-label="关闭面板" onClick={() => setMobilePanel(null)} />}
      {renameOpen && <div className="dialog-backdrop" role="presentation" onMouseDown={() => setRenameOpen(false)}><form className="rename-dialog" onSubmit={confirmRename} onMouseDown={(event) => event.stopPropagation()}><h2>重命名工作区</h2><input autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} aria-label="工作区名称" /><div className="dialog-actions"><button type="button" onClick={() => setRenameOpen(false)}>取消</button><button type="submit" className="primary-action" disabled={!renameValue.trim()}>保存</button></div></form></div>}
      {toast && <div className="toast"><Check size={16} />{toast}</div>}
    </div>
  )
}

function EmptyState({ workspace, onFolder, onTemplate }: { workspace: string; onFolder: () => void; onTemplate: () => void }) {
  return <div className="empty-state"><div className="hero-heading"><Fish size={34} strokeWidth={1.7} /><h3>DeepSeek Harness</h3><span className="preview-badge">Preview</span></div><button className="hero-workspace" onClick={onFolder}><FolderOpen size={16} />{workspace}<ChevronDown size={14} /></button><div className="empty-actions"><button onClick={onFolder}><FolderOpen size={14} />选择文件夹</button><button onClick={onTemplate}><FileText size={14} />提示词模板</button><button onClick={() => document.querySelector<HTMLTextAreaElement>('textarea')?.focus()}><Play size={14} />开始输入</button></div></div>
}

function MessageBubble({ message, onCopy }: { message: Message; onCopy: (text: string) => void }) {
  const isUser = message.role === 'user'
  return <div className={`message-row ${isUser ? 'user-row' : ''}`}><div className={`message-avatar ${isUser ? 'user-avatar' : ''}`}>{isUser ? <User size={15} /> : <Sparkles size={15} />}</div><div className="message-content"><div className="message-meta"><strong>{isUser ? '你' : 'DeepSeek'}</strong><time>{message.time}</time>{message.status === 'streaming' && <span className="streaming-label">生成中</span>}</div><div className={`bubble ${isUser ? 'user-bubble' : ''}`}>{message.content || <span className="cursor" />}</div>{!isUser && message.content && <div className="message-actions"><button onClick={() => onCopy(message.content)}><Copy size={13} />复制</button><button onClick={() => onCopy(message.content)}><Clipboard size={13} />引用</button></div>}</div></div>
}

function RangeField({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void }) {
  return <label className="range-field"><span><span>{label}</span><output>{display}</output></span><input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>
}

function ToolToggle({ icon, label, description, checked, onChange }: { icon: React.ReactNode; label: string; description: string; checked: boolean; onChange: () => void }) {
  return <label className="tool-toggle"><span className="tool-icon">{icon}</span><span className="tool-label"><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={checked} onChange={onChange} /><span className="switch" /></label>
}

function LogsPanel({ onClose }: { onClose: () => void }) {
  return <div className="logs-panel"><div className="logs-heading"><div><span className="eyebrow">RUN ACTIVITY</span><h2>运行日志</h2></div><button className="icon-button" aria-label="关闭运行日志" onClick={onClose}><X size={17} /></button></div><div className="log-item"><span className="log-status done"><Check size={12} /></span><div><strong>请求已发送</strong><small>POST /chat/completions · 0.2s</small></div></div><div className="log-item"><span className="log-status done"><Check size={12} /></span><div><strong>上下文已构建</strong><small>系统提示词 + 2 条消息 · 1.2K tokens</small></div></div><div className="log-item"><span className="log-status active"><Activity size={12} /></span><div><strong>输出流</strong><small>等待下一次运行</small></div></div></div>
}

export default App
