"use client"

import React, { useState, useEffect, useRef } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import {
  Html,
  Float,
  Stars,
  Sparkles,
  PerspectiveCamera,
} from "@react-three/drei"
import { EffectComposer, Bloom, Vignette, Noise } from "@react-three/postprocessing"
import * as THREE from "three"

// --- Constants ---
const TERMINAL_WIDTH = 5
const TERMINAL_HEIGHT = 3.2

// --- Icons ---
const CheckIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-400">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)

const WarningIcon = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-rose-500">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
)

// --- Types ---
type LogEntry = {
  id: string
  type: "info" | "warn" | "crit" | "ai" | "success"
  text: string
}

// --- Components ---

function ScanBeam({ status }: { status: string }) {
  const meshRef = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!meshRef.current) return
    const time = state.clock.getElapsedTime()
    const y = ((time * 0.7) % TERMINAL_HEIGHT) - TERMINAL_HEIGHT / 2
    meshRef.current.position.y = y
  })

  const color = status === "secure" ? "#10B981" : status === "alert" ? "#EF4444" : status === "remediating" ? "#8B5CF6" : "#06b6d4"

  return (
    <mesh ref={meshRef} position={[0, 0, 0.06]}>
      <planeGeometry args={[TERMINAL_WIDTH + 0.4, 0.1]} />
      <meshBasicMaterial color={color} transparent opacity={0.3} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
    </mesh>
  )
}

function TerminalContent({ command, logs, showCursor }: { command: string, logs: LogEntry[], status: string, showCursor: boolean }) {
  return (
    <div style={{
      width: "1200px",
      height: "800px",
      padding: "80px",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: "26px",
      color: "#f8fafc",
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
      justifyContent: "flex-start",
      pointerEvents: "none",
      userSelect: "none",
      backgroundColor: "rgba(2, 6, 23, 0.98)",
      border: "1px solid rgba(255, 255, 255, 0.1)",
    }}>
      {/* Header */}
      <div className="flex items-center gap-8 mb-12 opacity-90 border-b border-white/10 pb-8">
        <div className="flex gap-4">
          <div className="w-5 h-5 rounded-full bg-rose-500/30 border border-rose-500/50" />
          <div className="w-5 h-5 rounded-full bg-amber-500/30 border border-amber-500/50" />
          <div className="w-5 h-5 rounded-full bg-emerald-500/30 border border-emerald-500/50" />
        </div>
        <div className="flex-1 text-center text-xl font-black tracking-[0.4em] text-blue-500 uppercase">
          Autonomous Security Scanner
        </div>
      </div>

      {/* Input */}
      <div className="flex items-center gap-6 text-cyan-400 mb-12 font-bold text-3xl">
        <span className="text-emerald-500">➜</span>
        <span className="text-blue-500 opacity-70">~</span>
        <span className="text-slate-100">{command}</span>
        {showCursor && <span className="bg-cyan-500 w-5 h-10 block shadow-[0_0_20px_rgba(6,182,212,0.8)]" />}
      </div>

      {/* Logs */}
      <div className="flex flex-col gap-6">
        {logs.map((log) => (
          <div key={log.id} className="flex items-start gap-8 animate-in fade-in slide-in-from-left-8 duration-500">
            <span className={`px-4 py-1.5 rounded-md text-sm font-black uppercase tracking-widest ring-1 ${log.type === "info" ? "ring-slate-500/40 bg-slate-500/10 text-slate-400" :
                log.type === "warn" ? "ring-amber-500/40 bg-amber-500/10 text-amber-500" :
                  log.type === "crit" ? "ring-rose-500/40 bg-rose-500/10 text-rose-500" :
                    log.type === "ai" ? "ring-indigo-500/40 bg-indigo-500/10 text-indigo-400" :
                      "ring-emerald-500/40 bg-emerald-500/10 text-emerald-400"
              }`}>
              {log.type}
            </span>
            <span className={`text-3xl pt-1 ${log.type === "crit" ? "font-bold text-rose-400 drop-shadow-[0_0_10px_rgba(251,113,133,0.3)]" : "text-slate-300"}`}>
              {log.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function AlertCard({ visible }: { visible: boolean }) {
  if (!visible) return null
  return (
    <div className="bg-rose-950/95 backdrop-blur-3xl border-2 border-rose-500 rounded-3xl p-10 shadow-[0_40px_100px_rgba(0,0,0,0.9)] w-[600px] animate-in slide-in-from-right-32 fade-in duration-700 flex items-start gap-10 absolute left-[1250px] top-[100px]">
      <div className="bg-rose-500 p-8 rounded-3xl shrink-0 animate-pulse shadow-[0_0_40px_rgba(244,63,94,0.6)]">
        <WarningIcon />
      </div>
      <div>
        <h3 className="text-rose-50 font-black text-4xl mb-4 tracking-tighter uppercase italic">Threat Identified</h3>
        <p className="text-rose-200/90 text-2xl leading-relaxed font-bold">
          Active injection attempts detected. AI defense protocols engaged.
        </p>
      </div>
    </div>
  )
}

function StatusBadge({ visible }: { visible: boolean }) {
  if (!visible) return null
  return (
    <div className="bg-emerald-950/95 backdrop-blur-3xl border-2 border-emerald-500 rounded-3xl py-8 px-12 shadow-[0_40px_80px_rgba(0,0,0,0.8)] w-auto animate-in scale-in-90 fade-in duration-500 flex items-center gap-10 absolute bottom-[-80px] left-[-80px]">
      <div className="bg-emerald-500 p-6 rounded-full shrink-0 shadow-[0_0_30px_rgba(16,185,129,0.5)]">
        <CheckIcon />
      </div>
      <div>
        <p className="text-emerald-400 text-base uppercase font-black tracking-[0.5em] mb-2">Defense Status</p>
        <p className="text-white text-4xl font-black tracking-tight">SYSTEM IMMUNE</p>
      </div>
    </div>
  )
}

function TerminalScene() {
  const [command, setCommand] = useState("")
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [status, setStatus] = useState<"scanning" | "alert" | "remediating" | "secure">("scanning")
  const [showCursor, setShowCursor] = useState(true)

  useEffect(() => {
    let active = true
    const fullCommand = "owasp-scanner --target internal --aggressive"
    const runSequence = async () => {
      setCommand(""); setLogs([]); setStatus("scanning")
      for (let i = 0; i <= fullCommand.length; i++) {
        if (!active) return
        setCommand(fullCommand.slice(0, i))
        await new Promise(r => setTimeout(r, 30 + Math.random() * 20))
      }
      await new Promise(r => setTimeout(r, 800))
      const addLog = (log: LogEntry) => { if (active) setLogs(prev => [...prev, log].slice(-4)) }
      addLog({ id: "1", type: "info", text: "Probing endpoints..." })
      await new Promise(r => setTimeout(r, 600))
      addLog({ id: "2", type: "info", text: "Analyzing headers..." })
      await new Promise(r => setTimeout(r, 800))
      addLog({ id: "3", type: "warn", text: "A01: Vulnerability leak at /api" })
      await new Promise(r => setTimeout(r, 1000))
      addLog({ id: "4", type: "crit", text: "A03: SQLi injection detected!" })
      setStatus("alert")
      await new Promise(r => setTimeout(r, 2000))
      addLog({ id: "5", type: "ai", text: "Isolating threat & patching container..." })
      setStatus("remediating")
      await new Promise(r => setTimeout(r, 3000))
      addLog({ id: "6", type: "success", text: "Threat neutralized. Metrics normalized." })
      setStatus("secure")
      await new Promise(r => setTimeout(r, 6000))
      if (active) runSequence()
    }
    runSequence(); return () => { active = false }
  }, [])

  useEffect(() => { const i = setInterval(() => setShowCursor(c => !c), 500); return () => clearInterval(i) }, [])

  useFrame((state) => {
    state.camera.position.x = Math.sin(state.clock.elapsedTime * 0.15) * 0.1
    state.camera.position.y = Math.cos(state.clock.elapsedTime * 0.15) * 0.1
    state.camera.lookAt(0, 0, 0)
  })

  const neonColor = status === "secure" ? "#10B981" : status === "alert" ? "#EF4444" : status === "remediating" ? "#8B5CF6" : "#06b6d4"

  return (
    <group>
      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.5}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[TERMINAL_WIDTH, TERMINAL_HEIGHT, 0.2]} />
          <meshPhysicalMaterial color="#0f172a" metalness={0.9} roughness={0.1} transmission={0.95} thickness={0.5} transparent opacity={0.9} />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[TERMINAL_WIDTH + 0.05, TERMINAL_HEIGHT + 0.05, 0.22]} />
          <meshBasicMaterial color={neonColor} transparent opacity={0.2} wireframe />
        </mesh>
        <ScanBeam status={status} />
        <Html transform occlude="blending" position={[0, 0, 0.11]} scale={0.0041666666} style={{ width: "1200px", height: "800px" }}>
          <div className="relative w-full h-full">
            <TerminalContent command={command} logs={logs} status={status} showCursor={showCursor} />
            <AlertCard visible={status === "alert" || status === "remediating"} />
            <StatusBadge visible={status === "secure"} />
          </div>
        </Html>
      </Float>
    </group>
  )
}

export default function TerminalHero() {
  return (
    <section id="hero" className="relative w-full h-[650px] flex items-center justify-center overflow-hidden bg-[#020617]">
      <div className="absolute inset-0 z-0">
        <Canvas dpr={[1, 2]} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0, alpha: true }}>
          <SceneSetup />
          <TerminalScene />
          <EffectComposer>
            <Bloom luminanceThreshold={0.9} intensity={0.5} radius={0.3} />
            <Vignette eskil={false} offset={0.1} darkness={1.2} as={undefined as any} />
          </EffectComposer>
        </Canvas>
      </div>

      <div className="relative z-10 flex flex-col items-center pointer-events-none mb-[400px]">
        <div className="px-6 py-2 rounded-full bg-blue-500/10 border border-blue-500/20 backdrop-blur-xl mb-4">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inset-0 rounded-full bg-blue-500 opacity-75"></span>
              <span className="relative rounded-full h-3 w-3 bg-blue-600"></span>
            </span>
            <span className="text-blue-200 text-xs font-black tracking-[0.4em] uppercase">AI Active Guardian</span>
          </div>
        </div>
        <p className="text-slate-500 text-xs font-bold tracking-[0.2em] uppercase opacity-40">Securing your core infrastructure</p>
      </div>

      <div className="absolute bottom-0 left-0 w-full h-40 bg-gradient-to-t from-[#020617] to-transparent pointer-events-none z-20" />
    </section>
  )
}

function SceneSetup() {
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 0, 10]} fov={35} />
      <ambientLight intensity={0.4} />
      <pointLight position={[10, 10, 10]} intensity={1.5} color="#3b82f6" />
      <pointLight position={[-10, 10, 10]} intensity={1} color="#ef4444" />
      <Stars radius={100} depth={50} count={2000} factor={4} saturation={0} fade speed={1} />
      <Sparkles count={30} scale={10} size={2} speed={0.4} opacity={0.3} color="#60a5fa" />
    </>
  )
}
