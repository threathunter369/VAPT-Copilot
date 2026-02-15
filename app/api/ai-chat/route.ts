'use server'

import { type NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"

export async function POST(request: NextRequest) {
  try {
    const { message, scanResult, chatHistory } = await request.json()

    // Prepare context for AI
    const context = {
      tool: scanResult.tool,
      target: scanResult.params.target,
      findings: scanResult.findings,
      output: scanResult.output,
      timestamp: scanResult.timestamp,
      aiRecommendations: scanResult.aiRecommendations,
      userMessage: message,
      previousMessages: chatHistory.slice(-5), // last 5 messages
    }

    // Get AI response using Gemini only
    const aiResponse = await getAISecurityChatResponse(context)

    return NextResponse.json({
      response: aiResponse,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error("AI Chat API Error:", error)
    return NextResponse.json(
      { error: "Failed to get AI response" },
      { status: 500 }
    )
  }
}

// ============================
// Server-only AI function (Gemini Only)
// ============================
async function getAISecurityChatResponse(context: any): Promise<string> {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim()
    
    if (!apiKey) {
      console.error("[AI Chat API] GEMINI_API_KEY not set in environment")
      return "I apologize, but I am currently unable to provide a response because the GEMINI_API_KEY environment variable is not set. Please add your API key to .env.local file. You can get one at https://makersuite.google.com/app/apikey"
    }

    console.log(`[AI Chat API] Using Gemini key: ${apiKey.substring(0, 10)}...${apiKey.substring(apiKey.length - 4)}`)

    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-pro" })

    const prompt = buildSecurityChatPrompt(context)

    const result = await model.generateContent(prompt)
    return result.response.text()
  } catch (error: any) {
    console.error("Gemini API Error:", error)
    
    // Provide specific error messages based on the error type
    if (error.message?.includes("API key not valid") || error.status === 400) {
      return "I apologize, but the Gemini API key appears to be invalid or expired. Please check your .env.local file and ensure GEMINI_API_KEY is set to a valid API key from Google AI Studio (https://makersuite.google.com/app/apikey)."
    }
    
    if (error.message?.includes("quota") || error.status === 429) {
      return "I apologize, but the API quota has been exceeded. Please check your Google AI Studio account for quota limits."
    }
    
    return "I apologize, but I am currently unable to provide a response using the Gemini AI service. Error: " + (error.message || "Unknown error")
  }
}

// ============================
// Helper: Build Chat Prompt
// ============================
function buildSecurityChatPrompt(context: any) {
  return `You are an expert cybersecurity consultant and bug bounty hunter.

SCAN CONTEXT:
- Tool: ${context.tool}
- Target: ${context.target}
- Findings: ${context.findings}
- Timestamp: ${context.timestamp}

SCAN OUTPUT:
${context.output}

${context.aiRecommendations ? `
PREVIOUS AI ANALYSIS:
- Risk Level: ${context.aiRecommendations.riskLevel}
- Risk Score: ${context.aiRecommendations.riskScore}/10
- Priority Targets: ${context.aiRecommendations.priorityTargets?.join(", ")}
- Next Steps: ${context.aiRecommendations.nextSteps?.join("; ")}
` : ""}

CHAT HISTORY:
${context.previousMessages.map((msg: any) => `${msg.role}: ${msg.content}`).join("\n")}

USER QUESTION: ${context.userMessage}

Please provide actionable advice, commands, risk assessment, prioritization, next steps, and tool usage recommendations. Be professional and specific.`
}
