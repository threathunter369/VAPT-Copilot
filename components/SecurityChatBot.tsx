"use client"

import { useState, useRef, useEffect } from "react"
import { chatWithSecurityExpert, ChatMessage, ChatContext } from "@/lib/ai-service"
import { Send, X, Bot, User, Loader2, Sparkles, AlertTriangle } from "lucide-react"

interface SecurityChatBotProps {
    context?: ChatContext
    isOpen: boolean
    onClose: () => void
    title?: string
}

export function SecurityChatBot({ context, isOpen, onClose, title = "Security Assistant" }: SecurityChatBotProps) {
    const [messages, setMessages] = useState<ChatMessage[]>([
        {
            role: "assistant",
            content: context
                ? `Hello! I see you've run a ${context.tool} scan on ${context.target}. I've analyzed the ${context.findings} findings. How can I help you regarding this scan?`
                : "Hello! I am your AI Security Assistant. How can I help you with your vulnerability assessment today?"
        }
    ])
    const [input, setInput] = useState("")
    const [isLoading, setIsLoading] = useState(false)
    const messagesEndRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        scrollToBottom()
    }, [messages])

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }

    const handleSend = async () => {
        if (!input.trim() || isLoading) return

        const userMessage: ChatMessage = { role: "user", content: input }
        setMessages((prev) => [...prev, userMessage])
        setInput("")
        setIsLoading(true)

        try {
            // Prepare message history for context
            // Limit history to last 10 messages to avoid hitting token limits
            const history = [...messages, userMessage].slice(-10)

            const response = await chatWithSecurityExpert(history, context)

            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: response }
            ])
        } catch (error) {
            console.error("Chat error:", error)
            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: "I encountered an error while processing your request. Please try again." }
            ])
        } finally {
            setIsLoading(false)
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault()
            handleSend()
        }
    }

    if (!isOpen) return null

    return (
        <div className="fixed bottom-4 right-4 w-[400px] h-[600px] bg-gray-900 border border-gray-700 rounded-xl shadow-2xl flex flex-col overflow-hidden z-50 animate-in slide-in-from-bottom-5 fade-in duration-300 ring-1 ring-white/10">
            {/* Header */}
            <div className="bg-gray-800 p-4 flex items-center justify-between border-b border-gray-700">
                <div className="flex items-center space-x-2">
                    <div className="bg-purple-600/20 p-2 rounded-lg">
                        <Bot className="w-5 h-5 text-purple-400" />
                    </div>
                    <div>
                        <h3 className="font-semibold text-white text-sm">{title}</h3>
                        <div className="flex items-center space-x-1">
                            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                            <span className="text-xs text-gray-400">Online</span>
                        </div>
                    </div>
                </div>
                <button
                    onClick={onClose}
                    className="text-gray-400 hover:text-white transition-colors p-1 hover:bg-gray-700 rounded-full"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-900/50">
                {context && (
                    <div className="bg-blue-900/10 border border-blue-500/20 rounded-lg p-3 mb-4">
                        <div className="flex items-center space-x-2 text-blue-400 mb-1">
                            <Sparkles className="w-3 h-3" />
                            <span className="text-xs font-semibold uppercase tracking-wider">Context Active</span>
                        </div>
                        <p className="text-xs text-blue-200/80">
                            Analyzing <strong>{context.tool}</strong> results for {context.target} ({context.findings} findings).
                        </p>
                    </div>
                )}

                {messages.map((msg, idx) => (
                    <div
                        key={idx}
                        className={`flex items-start space-x-3 ${msg.role === "user" ? "flex-row-reverse space-x-reverse" : ""}`}
                    >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === "user"
                                ? "bg-blue-600 text-white"
                                : "bg-purple-600/20 text-purple-400"
                            }`}>
                            {msg.role === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                        </div>

                        <div className={`flex flex-col max-w-[80%] ${msg.role === "user" ? "items-end" : "items-start"}`}>
                            <div
                                className={`px-4 py-3 rounded-2xl text-sm ${msg.role === "user"
                                        ? "bg-blue-600 text-white rounded-br-none"
                                        : "bg-gray-800 text-gray-200 border border-gray-700 rounded-bl-none"
                                    }`}
                            >
                                {/* Simple markdown parsing for code blocks could be added here, currently just whitespace-pre-wrap */}
                                <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                            </div>
                            <span className="text-[10px] text-gray-500 mt-1 px-1">
                                {msg.role === "user" ? "You" : "AI Security Expert"}
                            </span>
                        </div>
                    </div>
                ))}
                {isLoading && (
                    <div className="flex items-start space-x-3">
                        <div className="w-8 h-8 rounded-full bg-purple-600/20 text-purple-400 flex items-center justify-center">
                            <Bot className="w-4 h-4" />
                        </div>
                        <div className="bg-gray-800 border border-gray-700 px-4 py-3 rounded-2xl rounded-bl-none flex items-center space-x-2">
                            <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                            <span className="text-gray-400 text-sm">Thinking...</span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-4 bg-gray-800 border-t border-gray-700">
                <div className="relative flex items-center">
                    <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask about remediation, specific CVEs, or exploitation..."
                        className="w-full bg-gray-900 text-white placeholder-gray-500 rounded-xl pl-4 pr-12 py-3 border border-gray-700 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all resize-none h-[50px] max-h-[120px] scrollbar-hide focus:outline-none text-sm"
                    />
                    <button
                        onClick={handleSend}
                        disabled={!input.trim() || isLoading}
                        className="absolute right-2 p-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white transition-colors"
                    >
                        <Send className="w-4 h-4" />
                    </button>
                </div>
                <p className="text-[10px] text-center text-gray-500 mt-2">
                    AI recommendations should be verified by human experts.
                </p>
            </div>
        </div>
    )
}
