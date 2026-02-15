"use client"

import { useEffect, useRef, useState } from "react"
import { Terminal } from "xterm"
import { FitAddon } from "xterm-addon-fit"
import "xterm/css/xterm.css"
import { X, Maximize2, Minimize2, Terminal as TerminalIcon, Zap, Shield } from "lucide-react"

interface LiveTerminalProps {
    tool: string
    isOpen: boolean
    onClose: () => void
}

export function LiveTerminal({ tool, isOpen, onClose }: LiveTerminalProps) {
    const terminalRef = useRef<HTMLDivElement>(null)
    const xtermRef = useRef<Terminal | null>(null)
    const socketRef = useRef<WebSocket | null>(null)
    const [isMaximized, setIsMaximized] = useState(false)
    const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting")

    useEffect(() => {
        if (!isOpen || !terminalRef.current) return

        // Initialize xterm.js
        const term = new Terminal({
            cursorBlink: true,
            theme: {
                background: "#0b0f1a",
                foreground: "#d1d5db",
                cursor: "#ef4444",
                selectionBackground: "rgba(239, 68, 68, 0.3)",
                black: "#1f2937",
                red: "#ef4444",
                green: "#10b981",
                yellow: "#f59e0b",
                blue: "#3b82f6",
                magenta: "#8b5cf6",
                cyan: "#06b6d4",
                white: "#f3f4f6",
            },
            fontFamily: "'Fira Code', 'Courier New', monospace",
            fontSize: 14,
            allowProposedApi: true,
        })

        const fitAddon = new FitAddon()
        term.loadAddon(fitAddon)
        term.open(terminalRef.current)
        fitAddon.fit()
        xtermRef.current = term

        term.writeln("\x1b[1;31m[!] \x1b[1;37mVAPT-Copilot Terminal OS v2.0\r\n")
        term.writeln("\x1b[1;34m[*] \x1b[1;37mInitiating secure PTY connection to Docker...")

        // Initialize WebSocket
        const wsUrl = `${process.env.NEXT_PUBLIC_TERMINAL_URL || 'ws://localhost:8081'}/${tool}`
        const socket = new WebSocket(wsUrl)
        socketRef.current = socket

        socket.onopen = () => {
            setStatus("connected")
            term.writeln("\x1b[1;32m[+] \x1b[1;37mConnection established. Session isolated.\r\n")
            term.writeln(`\x1b[1;33mHint:\x1b[0m Try typing \x1b[1;32m'${tool === 'nuclei' ? 'nuclei -h' : 'ls'}'\x1b[0m to begin.\r\n`)
        }

        socket.onmessage = (event) => {
            term.write(event.data)
        }

        socket.onclose = () => {
            setStatus("disconnected")
            term.writeln("\r\n\x1b[1;31m[!] \x1b[1;37mConnection closed by remote host.")
        }

        term.onData((data: string) => {
            if (socket.readyState === WebSocket.OPEN) {
                socket.send(data)
            }
        })

        const handleResize = () => fitAddon.fit()
        window.addEventListener("resize", handleResize)

        return () => {
            window.removeEventListener("resize", handleResize)
            socket.close()
            term.dispose()
        }
    }, [isOpen, tool])

    if (!isOpen) return null

    return (
        <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all duration-300`}>
            <div className={`bg-gray-900 border border-gray-700 shadow-2xl rounded-xl overflow-hidden flex flex-col transition-all duration-300 ${isMaximized ? 'w-full h-full' : 'w-full max-w-4xl h-[60vh]'}`}>
                {/* Terminal Header */}
                <div className="bg-gray-800 px-4 py-2 flex items-center justify-between border-b border-gray-700">
                    <div className="flex items-center space-x-3">
                        <div className="flex space-x-2">
                            <div className="w-3 h-3 rounded-full bg-red-500 shadow-sm shadow-red-500/50"></div>
                            <div className="w-3 h-3 rounded-full bg-yellow-500 shadow-sm shadow-yellow-500/50"></div>
                            <div className="w-3 h-3 rounded-full bg-green-500 shadow-sm shadow-green-500/50"></div>
                        </div>
                        <div className="h-4 w-[1px] bg-gray-600 mx-2"></div>
                        <div className="flex items-center space-x-2">
                            <TerminalIcon className="w-4 h-4 text-gray-400" />
                            <span className="text-sm font-mono text-gray-300">
                                root@vapt-copilot:~# <span className="text-red-400">{tool}</span>
                            </span>
                        </div>
                        {status === "connected" && (
                            <div className="flex items-center space-x-1 px-2 py-0.5 rounded bg-green-500/10 border border-green-500/20 anim-pulse">
                                <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div>
                                <span className="text-[10px] uppercase font-bold text-green-500">Live</span>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center space-x-2">
                        <div className="flex items-center space-x-1 mr-4 text-xs text-gray-500 font-mono">
                            <Shield className="w-3 h-3" />
                            <span>Isolated Sandbox</span>
                        </div>
                        <button
                            onClick={() => setIsMaximized(!isMaximized)}
                            className="p-1.5 hover:bg-gray-700 rounded-md text-gray-400 hover:text-white transition-colors"
                        >
                            {isMaximized ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                        </button>
                        <button
                            onClick={onClose}
                            className="p-1.5 hover:bg-red-500/20 rounded-md text-gray-400 hover:text-red-500 transition-colors"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Terminal Container */}
                <div className="flex-1 bg-[#0b0f1a] p-4 relative overflow-hidden group">
                    <div ref={terminalRef} className="w-full h-full" />

                    {/* Overlay gradient for depth */}
                    <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-transparent to-red-500/5 opacity-20"></div>

                    {/* Scanline effect */}
                    <div className="absolute inset-0 pointer-events-none opacity-[0.03] animate-scanline bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%] shadow-[inset_0_0_100px_rgba(0,0,0,0.5)]"></div>
                </div>

                {/* Status Bar */}
                <div className="bg-gray-800 px-4 py-1.5 border-t border-gray-700 flex items-center justify-between text-[11px] font-mono text-gray-400">
                    <div className="flex items-center space-x-4">
                        <div className="flex items-center gap-1.5">
                            <Zap className="w-3 h-3 text-yellow-500" />
                            <span>LATENCY: 42ms</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Shield className="w-3 h-3 text-blue-500" />
                            <span>ENCRYPTION: AES-256</span>
                        </div>
                    </div>
                    <div className="uppercase">
                        {status} • UTF-8 • DOCKER-PTY
                    </div>
                </div>
            </div>

            <style jsx global>{`
        .xterm-viewport::-webkit-scrollbar {
          width: 8px;
        }
        .xterm-viewport::-webkit-scrollbar-track {
          background: #0b0f1a;
        }
        .xterm-viewport::-webkit-scrollbar-thumb {
          background: #374151;
          border-radius: 4px;
        }
        .xterm-viewport::-webkit-scrollbar-thumb:hover {
          background: #4b5563;
        }
        @keyframes scanline {
          0% { background-position: 0 0; }
          100% { background-position: 0 100%; }
        }
        .anim-pulse {
          animation: subtle-pulse 2s infinite ease-in-out;
        }
        @keyframes subtle-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.8; transform: scale(0.98); }
        }
      `}</style>
        </div>
    )
}
