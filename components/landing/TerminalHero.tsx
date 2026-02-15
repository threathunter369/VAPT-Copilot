"use client"

import React, { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"

// --- Types ---
type LogEntry = {
  id: string
  type: "info" | "warn" | "crit" | "ai" | "success"
  text: string
}

type Status = "scanning" | "alert" | "remediating" | "secure"

// --- Icons ---
const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)

const WarningIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
)

// --- Terminal Window Component ---
function TerminalWindow({ 
  command, 
  logs, 
  showCursor, 
  status 
}: { 
  command: string
  logs: LogEntry[]
  showCursor: boolean
  status: Status
}) {
  return (
    <div className="relative w-full max-w-2xl mx-auto">
      {/* Glassmorphism Terminal Container */}
      <div 
        className="relative rounded-xl overflow-hidden"
        style={{
          background: "linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(2, 6, 23, 0.98) 100%)",
          border: "1px solid rgba(6, 182, 212, 0.3)",
          boxShadow: `
            0 0 0 1px rgba(6, 182, 212, 0.1),
            0 20px 60px rgba(0, 0, 0, 0.5),
            0 0 40px rgba(6, 182, 212, 0.1),
            inset 0 1px 0 rgba(255, 255, 255, 0.05)
          `,
        }}
      >
        {/* Top Bar */}
        <div 
          className="flex items-center px-4 py-3 border-b"
          style={{
            background: "rgba(15, 23, 42, 0.8)",
            borderColor: "rgba(6, 182, 212, 0.15)"
          }}
        >
          {/* Window Controls */}
          <div className="flex items-center gap-2 mr-4">
            <div className="w-3 h-3 rounded-full bg-red-500/80 shadow-[0_0_6px_rgba(239,68,68,0.5)]" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/80 shadow-[0_0_6px_rgba(234,179,8,0.5)]" />
            <div className="w-3 h-3 rounded-full bg-green-500/80 shadow-[0_0_6px_rgba(34,197,94,0.5)]" />
          </div>
          
          {/* API Endpoint */}
          <div 
            className="flex-1 text-center text-xs font-mono px-4 py-1 rounded-md"
            style={{
              background: "rgba(6, 182, 212, 0.08)",
              color: "rgba(103, 232, 249, 0.8)",
              border: "1px solid rgba(6, 182, 212, 0.15)"
            }}
          >
            https://api.production.internal/v1/scan
          </div>
        </div>

        {/* Terminal Content */}
        <div className="relative p-5 min-h-[280px] font-mono text-sm">
          {/* Scan Beam Effect */}
          <div 
            className="absolute left-0 right-0 h-[2px] pointer-events-none z-10"
            style={{
              background: "linear-gradient(to right, transparent 0%, rgba(6, 182, 212, 0.8) 50%, transparent 100%)",
              boxShadow: "0 0 20px rgba(6, 182, 212, 0.6), 0 0 40px rgba(6, 182, 212, 0.3)",
              animation: "scanBeam 3s ease-in-out infinite"
            }}
          />

          {/* Command Input */}
          <div className="flex items-center gap-2 mb-4">
            <span className="text-green-400 font-bold">➜</span>
            <span className="text-blue-400">~</span>
            <span className="text-slate-200">{command}</span>
            {showCursor && (
              <span 
                className="inline-block w-2 h-4 bg-cyan-400 ml-1"
                style={{ animation: "cursorBlink 1s step-end infinite" }}
              />
            )}
          </div>

          {/* Logs */}
          <div className="space-y-2">
            {logs.map((log, index) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
                className="flex items-start gap-2"
              >
                <span 
                  className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider min-w-[60px] text-center"
                  style={{
                    ...(log.type === "info" && {
                      background: "rgba(59, 130, 246, 0.15)",
                      color: "#60a5fa",
                      border: "1px solid rgba(59, 130, 246, 0.25)"
                    }),
                    ...(log.type === "warn" && {
                      background: "rgba(234, 179, 8, 0.15)",
                      color: "#facc15",
                      border: "1px solid rgba(234, 179, 8, 0.25)"
                    }),
                    ...(log.type === "crit" && {
                      background: "rgba(239, 68, 68, 0.15)",
                      color: "#f87171",
                      border: "1px solid rgba(239, 68, 68, 0.25)",
                      boxShadow: "0 0 10px rgba(239, 68, 68, 0.2)"
                    }),
                    ...(log.type === "ai" && {
                      background: "rgba(139, 92, 246, 0.15)",
                      color: "#c4b5fd",
                      border: "1px solid rgba(139, 92, 246, 0.25)"
                    }),
                    ...(log.type === "success" && {
                      background: "rgba(34, 197, 94, 0.15)",
                      color: "#4ade80",
                      border: "1px solid rgba(34, 197, 94, 0.25)"
                    })
                  }}
                >
                  [{log.type}]
                </span>
                <span 
                  className="pt-0.5"
                  style={{
                    color: log.type === "crit" ? "#fca5a5" : "#94a3b8"
                  }}
                >
                  {log.text}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Vignette Overlay */}
        <div 
          className="absolute inset-0 pointer-events-none rounded-xl"
          style={{
            background: "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.4) 100%)",
            boxShadow: "inset 0 0 80px rgba(0,0,0,0.5)"
          }}
        />
      </div>

      {/* Global Styles */}
      <style jsx>{`
        @keyframes scanBeam {
          0% { top: 60px; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 260px; opacity: 0; }
        }
        @keyframes cursorBlink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0; }
        }
      `}</style>
    </div>
  )
}

// --- Alert Card Component ---
function AlertCard({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, x: 50, scale: 0.9 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 30, scale: 0.95 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="absolute right-0 top-4 z-20"
          style={{ transform: "translateX(calc(100% + 20px))" }}
        >
          <div
            className="rounded-lg p-4 w-56"
            style={{
              background: "linear-gradient(135deg, rgba(127, 29, 29, 0.9) 0%, rgba(69, 10, 10, 0.95) 100%)",
              border: "1px solid rgba(239, 68, 68, 0.4)",
              boxShadow: "0 10px 40px rgba(0,0,0,0.5), 0 0 30px rgba(239, 68, 68, 0.2)"
            }}
          >
            <div className="flex items-start gap-3">
              <div 
                className="p-2 rounded-full"
                style={{ 
                  background: "rgba(239, 68, 68, 0.2)",
                  animation: "pulse 2s infinite"
                }}
              >
                <div className="text-red-400">
                  <WarningIcon />
                </div>
              </div>
              <div>
                <h3 className="text-red-200 font-bold text-sm mb-1">Critical Vulnerability</h3>
                <p className="text-red-300/80 text-xs leading-relaxed">
                  SQL Injection detected in search parameter
                </p>
              </div>
            </div>
          </div>
          <style jsx>{`
            @keyframes pulse {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.5; }
            }
          `}</style>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// --- Status Badge Component ---
function StatusBadge({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.95 }}
          transition={{ duration: 0.3 }}
          className="absolute -bottom-3 left-6 z-20"
        >
          <div
            className="rounded-lg py-2 px-4 flex items-center gap-3"
            style={{
              background: "linear-gradient(135deg, rgba(6, 78, 59, 0.95) 0%, rgba(20, 83, 45, 0.95) 100%)",
              border: "1px solid rgba(34, 197, 94, 0.4)",
              boxShadow: "0 10px 30px rgba(0,0,0,0.4), 0 0 20px rgba(34, 197, 94, 0.2)"
            }}
          >
            <div 
              className="p-1.5 rounded-full"
              style={{ background: "rgba(34, 197, 94, 0.2)" }}
            >
              <div className="text-green-400">
                <CheckIcon />
              </div>
            </div>
            <div>
              <p className="text-green-400 text-[10px] uppercase font-bold tracking-wider">Status</p>
              <p className="text-white text-sm font-bold">System Secure</p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// --- Main Component ---
export default function TerminalHero() {
  const [command, setCommand] = useState("")
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [status, setStatus] = useState<Status>("scanning")
  const [showCursor, setShowCursor] = useState(true)
  const [key, setKey] = useState(0) // Used to force re-render for loop

  // Animation Sequence
  useEffect(() => {
    let active = true
    const fullCommand = "owasp-scanner --target production --full-scan"
    
    const runSequence = async () => {
      // Reset state
      setCommand("")
      setLogs([])
      setStatus("scanning")

      // Type command
      for (let i = 0; i <= fullCommand.length; i++) {
        if (!active) return
        setCommand(fullCommand.slice(0, i))
        await new Promise(r => setTimeout(r, 50 + Math.random() * 30))
      }

      await new Promise(r => setTimeout(r, 400))

      // Add logs
      const addLog = (log: LogEntry) => {
        if (!active) return
        setLogs(prev => [...prev.slice(-6), log])
      }

      addLog({ id: "1", type: "info", text: "Initializing scan engine v2.5.0..." })
      await new Promise(r => setTimeout(r, 600))

      addLog({ id: "2", type: "info", text: "Target identified: AWS EKS Cluster (us-east-1)" })
      await new Promise(r => setTimeout(r, 900))

      addLog({ id: "3", type: "warn", text: "A01: Broken Access Control detected at /admin" })
      await new Promise(r => setTimeout(r, 1200))

      addLog({ id: "4", type: "crit", text: "A03: SQL Injection confirmed in search param" })
      setStatus("alert")
      await new Promise(r => setTimeout(r, 2500))

      addLog({ id: "5", type: "ai", text: "Analyzing exploit chain for remediation..." })
      setStatus("remediating")
      await new Promise(r => setTimeout(r, 2000))

      addLog({ id: "6", type: "success", text: "Remediation patch generated & applied." })
      setStatus("secure")
      await new Promise(r => setTimeout(r, 4000))

      // Restart loop
      if (active) {
        await new Promise(r => setTimeout(r, 2000))
        setKey(k => k + 1) // Force re-render
      }
    }

    runSequence()
    return () => { active = false }
  }, [key])

  // Cursor blink
  useEffect(() => {
    const interval = setInterval(() => setShowCursor(prev => !prev), 530)
    return () => clearInterval(interval)
  }, [])

  return (
    <section 
      id="hero-terminal" 
      className="relative w-full min-h-[500px] flex items-center justify-center overflow-hidden py-12"
      style={{
        background: "linear-gradient(180deg, #020617 0%, #0f172a 50%, #020617 100%)"
      }}
    >
      {/* Background Glow Effects */}
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at 50% 50%, rgba(6, 182, 212, 0.08) 0%, transparent 60%)"
        }}
      />
      
      {/* Animated Particles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(6)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 rounded-full"
            style={{
              background: "rgba(6, 182, 212, 0.4)",
              boxShadow: "0 0 10px rgba(6, 182, 212, 0.5)",
              left: `${15 + i * 15}%`,
              top: `${20 + (i % 3) * 25}%`
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.2, 0.6, 0.2],
              scale: [1, 1.2, 1]
            }}
            transition={{
              duration: 3 + i * 0.5,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.3
            }}
          />
        ))}
      </div>

      {/* Main Content */}
      <div className="relative z-10 w-full max-w-4xl mx-auto px-4">
        {/* Badge */}
        <div className="flex flex-col items-center mb-10">
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full mb-3"
            style={{
              background: "rgba(6, 182, 212, 0.1)",
              border: "1px solid rgba(6, 182, 212, 0.25)",
              boxShadow: "0 0 20px rgba(6, 182, 212, 0.1)"
            }}
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
            </span>
            <span className="text-cyan-300 text-xs font-semibold tracking-wide uppercase">AI Active Protection</span>
          </motion.div>
          <p className="text-slate-500 text-sm">
            Your infrastructure is being actively protected by intelligent AI
          </p>
        </div>

        {/* Terminal with Alert Cards Container */}
        <div className="relative">
          <TerminalWindow 
            command={command}
            logs={logs}
            showCursor={showCursor}
            status={status}
          />
          
          {/* Floating Alert Card - positioned relative to container */}
          <div className="absolute right-0 top-8 transform translate-x-[calc(100%+16px)] hidden lg:block">
            <AlertCard visible={status === "alert" || status === "remediating"} />
          </div>
          
          {/* Status Badge */}
          <StatusBadge visible={status === "secure"} />
        </div>
      </div>

      {/* Bottom Fade */}
      <div 
        className="absolute bottom-0 left-0 w-full h-20 pointer-events-none"
        style={{
          background: "linear-gradient(to top, #020617, transparent)"
        }}
      />
    </section>
  )
}
