"use server"

import { GoogleGenerativeAI } from "@google/generative-ai"

// AI Service Integration for Real-time Security Analysis - GEMINI ONLY
interface AIAnalysisRequest {
  tool: string
  target: string
  scanOutput: string
  findings: number
  scanType: "reconnaissance" | "vulnerability" | "exploitation"
}

interface AIRecommendations {
  riskAssessment: string
  nextSteps: string[]
  commands: string[]
  priorityTargets: string[]
  cveDetails?: Record<string, any>
  exploitDetails?: Record<string, any>
  remediationSteps: string[]
  businessImpact: string
}

export interface ChatMessage {
  role: "user" | "assistant" | "system"
  content: string
}

export interface ChatContext {
  tool?: string
  target?: string
  scanOutput?: string
  findings?: number
}

class AISecurityAnalyzer {
  private genAI?: GoogleGenerativeAI

  private initGemini() {
    const apiKey = process.env.GEMINI_API_KEY?.trim()
    if (!apiKey) {
      console.error("[AI Service] GEMINI_API_KEY is not set in environment variables")
      return null
    }
    
    // Log partial key for debugging (safely)
    console.log(`[AI Service] Initializing Gemini with key: ${apiKey.substring(0, 10)}...${apiKey.substring(apiKey.length - 4)}`)
    
    if (!this.genAI) {
      this.genAI = new GoogleGenerativeAI(apiKey)
    }
    return this.genAI
  }

  async analyzeSecurityScan(
    request: AIAnalysisRequest,
  ): Promise<AIRecommendations> {
    try {
      const geminiResult = await this.analyzeWithGemini(request)
      if (geminiResult) return geminiResult

      return this.simulateSecurityAnalysis(request)
    } catch (error) {
      console.error("AI Analysis failed, using simulation:", error)
      return this.simulateSecurityAnalysis(request)
    }
  }

  async chat(messages: ChatMessage[], context?: ChatContext): Promise<string> {
    try {
      const geminiResult = await this.chatWithGemini(messages, context)
      if (geminiResult) return geminiResult

      return this.simulateChatResponse(messages, context)
    } catch (error) {
      console.error("AI Chat failed, using simulation:", error)
      return this.simulateChatResponse(messages, context)
    }
  }

  // =========================
  // ✅ GEMINI
  // =========================
  private async analyzeWithGemini(
    request: AIAnalysisRequest,
  ): Promise<AIRecommendations | null> {
    try {
      const genAI = this.initGemini()
      if (!genAI) return null

      const prompt = this.buildSecurityAnalysisPrompt(request)
      const model = genAI.getGenerativeModel({
        model: "gemini-1.5-flash",
      })

      const result = await model.generateContent(prompt)
      const text = result.response.text()

      return text ? this.parseAIResponse(text, request) : null
    } catch (error) {
      console.error("Gemini analysis failed:", error)
      return null
    }
  }

  private async chatWithGemini(
    messages: ChatMessage[],
    context?: ChatContext,
  ): Promise<string | null> {
    try {
      const genAI = this.initGemini()
      if (!genAI) {
        console.error("[AI Chat] Gemini AI not initialized - check GEMINI_API_KEY in .env.local")
        return null
      }

      const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" })
      const systemPrompt = this.buildSystemPrompt(context)

      const history = messages.slice(0, -1).map(m => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      }))

      const chat = model.startChat({
        history: [
          {
            role: "user",
            parts: [{ text: systemPrompt }],
          },
          {
            role: "model",
            parts: [{ text: "Understood. I am ready to assist as a security expert." }],
          },
          ...history
        ],
      })

      const lastMessage = messages[messages.length - 1]
      const result = await chat.sendMessage(lastMessage.content)
      return result.response.text()
    } catch (error: any) {
      console.error("Gemini chat failed:", error)
      
      // Check for specific API key errors
      if (error.message?.includes("API key not valid") || error.status === 400) {
        console.error("[AI Chat] Invalid API key. Please check GEMINI_API_KEY in .env.local")
        return "I apologize, but the Gemini API key appears to be invalid or expired. Please check your .env.local file and ensure GEMINI_API_KEY is set to a valid API key from Google AI Studio (https://makersuite.google.com/app/apikey)."
      }
      
      return null
    }
  }

  // =========================
  // 🎭 SIMULATION (Fallback)
  // =========================
  private simulateSecurityAnalysis(request: AIAnalysisRequest): AIRecommendations {
    console.log("Simulating analysis for:", request.tool)
    const isExploit = request.scanType === "exploitation"
    const isRecon = request.scanType === "reconnaissance"

    const baseResponse = {
      riskAssessment: request.findings > 0 ? (request.findings > 5 ? "Critical" : "High") : "Medium",
      businessImpact: request.findings > 0
        ? "Potential for unauthorized access to core infrastructure and exposure of internal service data."
        : "Low immediate risk, but service fingerprinting allows for targeted future attacks.",
      nextSteps: [
        "Review tool output logs for specific endpoint failures",
        "Enable additional logging on the target infrastructure",
        "Perform manual verification of the most severe findings"
      ],
      commands: [
        `nmap -sV --script=vuln ${request.target}`,
        `nuclei -u ${request.target} -t cves/`
      ],
      priorityTargets: [request.target],
      remediationSteps: [
        "Update all service banners to prevent version leak",
        "Implement rate limiting on the identified endpoints"
      ],
      cveDetails: {},
      exploitDetails: {}
    }

    // Tool specific enhancements
    if (request.tool.toLowerCase().includes("sqlmap")) {
      baseResponse.riskAssessment = "Critical"
      baseResponse.businessImpact = "Direct access to database contents leading to full PII leak."
      baseResponse.remediationSteps.unshift("Use parameterized queries in all SQL statements.")
      baseResponse.exploitDetails = { type: "SQL Injection", vector: "Boolean-based blind" }
    } else if (isRecon) {
      baseResponse.riskAssessment = "Low to Medium"
      baseResponse.businessImpact = "Information disclosure of subdomains and service topology."
      baseResponse.nextSteps.push("Perform port scanning on newly discovered subdomains.")
    }

    return baseResponse as AIRecommendations
  }

  private simulateChatResponse(messages: ChatMessage[], context?: ChatContext): string {
    const lastMsg = messages[messages.length - 1].content.toLowerCase()
    const words = lastMsg.split(/\s+/)

    if (context) {
      if (lastMsg.includes("fix") || lastMsg.includes("remediate") || lastMsg.includes("solution") || lastMsg.includes("error")) {
        return `I see the error in the ${context.tool} scan: "${context.scanOutput?.substring(0, 100)}...". 

This typically happens when a target is unreachable or the tool encountered a configuration issue. For ${context.tool}, I recommend:
1. **Verify Connectivity**: Check if ${context.target} is actually up.
2. **Check Permissions**: Ensure you have authorization for this target.
3. **Local Install**: If you aren't using Docker, ensure '${context.tool}' is in your system PATH.

Would you like the specific command to verify this manually?`
      }
    }

    if (words.includes("hello") || words.includes("hi") || words.includes("hey")) {
      return "Hello! I am your AI Security Expert. I can help you analyze vulnerabilities, suggest remediation strategies, and explain complex security concepts. How can I assist you today?"
    }

    if (lastMsg.includes("what is") || lastMsg.includes("help") || lastMsg.includes("explain")) {
      return `I am analyzing the current context for ${context?.tool || "your security assessment"}. The findings suggest we should focus on ${context?.findings || 0} potential issues. What specifically would you like me to explain?`
    }

    return "I understand your concern. To address this accurately, we should verify the tool's output and cross-reference it with known CVE databases. Would you like me to look up specific remediation steps for the detected findings?"
  }

  private buildSystemPrompt(context?: ChatContext): string {
    let prompt = `You are an elite cybersecurity expert and penetration testing assistant. 
Your goal is to help the user understand security findings, remediation steps, and potential exploits.
Always provide safe, ethical, and actionable advice.`

    if (context) {
      prompt += `\n\nCURRENT SCAN CONTEXT:
Tool Used: ${context.tool || "N/A"}
Target: ${context.target || "N/A"}
Findings Count: ${context.findings || 0}
Scan Output Snippet:
${context.scanOutput ? context.scanOutput.substring(0, 1000) + "..." : "No output available"}
`
    }

    return prompt
  }

  private buildSecurityAnalysisPrompt(request: AIAnalysisRequest): string {
    return `
As a senior cybersecurity expert, analyze this ${request.scanType} scan result and provide detailed security recommendations:

SCAN DETAILS:
- Tool: ${request.tool}
- Target: ${request.target}
- Findings: ${request.findings}
- Scan Type: ${request.scanType}

SCAN OUTPUT:
${request.scanOutput}

Respond ONLY in valid JSON using this schema:
{
  "riskAssessment": "",
  "businessImpact": "",
  "nextSteps": [],
  "commands": [],
  "priorityTargets": [],
  "remediationSteps": [],
  "cveDetails": {},
  "exploitDetails": {}
}
`
  }

  private parseAIResponse(
    aiResponse: string,
    request: AIAnalysisRequest,
  ): AIRecommendations {
    try {
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        return {
          riskAssessment: parsed.riskAssessment || "Medium risk identified",
          businessImpact:
            parsed.businessImpact ||
            "Potential security impact to business operations",
          nextSteps: parsed.nextSteps || [],
          commands: parsed.commands || [],
          priorityTargets: parsed.priorityTargets || [],
          remediationSteps: parsed.remediationSteps || [],
          cveDetails: parsed.cveDetails,
          exploitDetails: parsed.exploitDetails,
        }
      }
    } catch (error) {
      console.error("Failed to parse AI response:", error)
    }

    return this.simulateSecurityAnalysis(request)
  }
}

const aiSecurityAnalyzer = new AISecurityAnalyzer()

export async function getAISecurityAnalysis(
  tool: string,
  target: string,
  scanOutput: string,
  findings: number,
  scanType: "reconnaissance" | "vulnerability" | "exploitation",
): Promise<AIRecommendations> {
  return aiSecurityAnalyzer.analyzeSecurityScan({
    tool,
    target,
    scanOutput,
    findings,
    scanType,
  })
}

export async function chatWithSecurityExpert(
  messages: ChatMessage[],
  context?: ChatContext
): Promise<string> {
  return aiSecurityAnalyzer.chat(messages, context)
}
