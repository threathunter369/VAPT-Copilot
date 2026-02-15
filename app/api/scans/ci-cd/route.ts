import { NextRequest, NextResponse } from "next/server"
import { generateGitHubActionWorkflow, generateGitLabCIConfig, generateAPIToken } from "@/lib/ci-cd-integration"
import { adminDb } from "@/lib/firebase-admin"

// POST /api/scans/ci-cd/generate - Generate CI/CD pipeline configuration
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { platform, target, scanConfig, tenantId } = body

    if (!platform || !target) {
      return NextResponse.json(
        { error: "Platform and target are required" },
        { status: 400 }
      )
    }

    // Get current user for token generation
    const authHeader = req.headers.get("authorization")
    let userId = "anonymous"
    
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7)
      // In a real implementation, verify the token and get user
      // For now, we'll use a placeholder
    }

    // Generate or retrieve API token for CI/CD
    const effectiveTenantId = tenantId || "default"
    
    // Generate CI/CD configuration
    let config: string
    let setupInstructions: string

    switch (platform.toLowerCase()) {
      case "github":
      case "github-actions":
        config = generateGitHubActionWorkflow(effectiveTenantId, "YOUR_API_TOKEN")
        setupInstructions = `
1. Go to your GitHub repository Settings > Secrets and Variables > Actions
2. Add a new repository secret named 'VAPT_TOKEN' with your API token
3. Create .github/workflows/security-scan.yml with the generated workflow
4. Push to trigger your first security scan
        `.trim()
        break

      case "gitlab":
      case "gitlab-ci":
        config = generateGitLabCIConfig(effectiveTenantId, "YOUR_API_TOKEN")
        setupInstructions = `
1. Go to your GitLab project Settings > CI/CD > Variables
2. Add a protected variable named 'VAPT_TOKEN' with your API token
3. Create .gitlab-ci.yml in your repository root with the generated config
4. Push to trigger the pipeline
        `.trim()
        break

      case "jenkins":
        config = generateJenkinsPipeline(target, scanConfig)
        setupInstructions = `
1. Install the Pipeline plugin in Jenkins if not already installed
2. Create a new Pipeline job
3. In the Pipeline section, select 'Pipeline script' and paste the generated code
4. Add 'VAPT_TOKEN' credential in Jenkins Credentials store
5. Build the job to trigger the scan
        `.trim()
        break

      case "azure":
      case "azure-devops":
        config = generateAzurePipeline(target, scanConfig)
        setupInstructions = `
1. Go to Azure DevOps > Pipelines > Library
2. Add a variable group with 'vapt-token' secret
3. Create azure-pipelines.yml with the generated configuration
4. Run the pipeline to trigger the scan
        `.trim()
        break

      default:
        return NextResponse.json(
          { error: `Unsupported platform: ${platform}. Supported: github, gitlab, jenkins, azure` },
          { status: 400 }
        )
    }

    return NextResponse.json({
      success: true,
      platform,
      config,
      setupInstructions,
      scanConfig: {
        target,
        ...scanConfig
      }
    })
  } catch (error: any) {
    console.error("CI/CD generation error:", error)
    return NextResponse.json(
      { error: error.message || "Failed to generate CI/CD configuration" },
      { status: 500 }
    )
  }
}

// GET /api/scans/ci-cd/webhook - Get webhook URL for CI/CD integration
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const tenantId = searchParams.get("tenantId")

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.vaptcopilot.com"
    const webhookUrl = `${baseUrl}/api/ci/webhook`

    return NextResponse.json({
      success: true,
      webhookUrl,
      documentation: `${baseUrl}/docs/ci-cd-integration`,
      example: {
        curl: `curl -X POST ${webhookUrl} \\
  -H "Content-Type: application/json" \\
  -H "X-API-Token: YOUR_API_TOKEN" \\
  -d '{
    "repository": "my-org/my-repo",
    "branch": "main",
    "commit": "abc123",
    "url": "https://myapp.com"
  }'`
      }
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to get webhook info" },
      { status: 500 }
    )
  }
}

// Generate Jenkins pipeline
function generateJenkinsPipeline(target: string, scanConfig: any): string {
  return `pipeline {
    agent any
    
    environment {
        VAPT_API_URL = '${process.env.NEXT_PUBLIC_APP_URL || "https://app.vaptcopilot.com"}'
        VAPT_TOKEN = credentials('vapt-token')
    }
    
    stages {
        stage('Security Scan') {
            steps {
                script {
                    def payload = """{
                        \\"repository\\": \\"${'$'}{env.JOB_NAME}\\",
                        \\"branch\\": \\"${'$'}{env.BRANCH_NAME ?: 'main'}\\",
                        \\"commit\\": \\"${'$'}{env.GIT_COMMIT ?: 'unknown'}\\",
                        \\"url\\": \\"${target}\\",
                        \\"scanConfig\\": {
                            \\"scanType\\": \\"${scanConfig?.scanType || 'web_app_scan'}\\",
                            \\"modules\\": ${JSON.stringify(scanConfig?.modules || ['web_scan', 'vulnerability_scan'])}
                        }
                    }"""
                    
                    def response = httpRequest(
                        url: "${'$'}{VAPT_API_URL}/api/ci/webhook",
                        httpMode: 'POST',
                        contentType: 'APPLICATION_JSON',
                        customHeaders: [[name: 'X-API-Token', value: "\${VAPT_TOKEN}"]],
                        requestBody: payload
                    )
                    
                    def result = readJSON text: response.content
                    env.SCAN_ID = result.jobId
                    echo "Security scan started: ${'$'}{result.jobId}"
                }
            }
        }
        
        stage('Wait for Results') {
            steps {
                script {
                    timeout(time: 10, unit: 'MINUTES') {
                        waitUntil {
                            def statusResponse = httpRequest(
                                url: "${'$'}{VAPT_API_URL}/api/scans/${'$'}{env.SCAN_ID}/status",
                                httpMode: 'GET',
                                customHeaders: [[name: 'X-API-Token', value: "${'$'}{VAPT_TOKEN}"]]
                            )
                            def status = readJSON text: statusResponse.content
                            return status.status == 'completed' || status.status == 'failed'
                        }
                    }
                    
                    def resultResponse = httpRequest(
                        url: "${'$'}{VAPT_API_URL}/api/scans/${'$'}{env.SCAN_ID}/summary",
                        httpMode: 'GET',
                        customHeaders: [[name: 'X-API-Token', value: "\${VAPT_TOKEN}"]]
                    )
                    def summary = readJSON text: resultResponse.content
                    
                    if (summary.criticalCount > 0 || summary.highCount > 0) {
                        error "Security scan found critical or high severity issues!"
                    }
                    
                    echo "Security scan passed. Issues found: ${'$'}{summary.totalFindings}"
                }
            }
        }
    }
    
    post {
        always {
            // Archive scan results
            script {
                def reportResponse = httpRequest(
                    url: "${'$'}{VAPT_API_URL}/api/scans/${'$'}{env.SCAN_ID}/report",
                    httpMode: 'GET',
                    customHeaders: [[name: 'X-API-Token', value: "${'$'}{VAPT_TOKEN}"]]
                )
                writeFile file: 'security-report.html', text: reportResponse.content
                archiveArtifacts artifacts: 'security-report.html'
            }
        }
    }
}`
}

// Generate Azure DevOps pipeline
function generateAzurePipeline(target: string, scanConfig: any): string {
  return `trigger:
  branches:
    include:
      - main
      - develop

pr:
  branches:
    include:
      - main

variables:
  - group: vapt-secrets

steps:
- task: PythonScript@0
  displayName: 'Trigger Security Scan'
  inputs:
    scriptSource: 'inline'
    script: |
      import requests
      import json
      import os
      import time
      import sys

      api_url = '${process.env.NEXT_PUBLIC_APP_URL || "https://app.vaptcopilot.com"}'
      token = os.environ['VAPT_TOKEN']
      
      payload = {
          "repository": "$(Build.Repository.Name)",
          "branch": "$(Build.SourceBranchName)",
          "commit": "$(Build.SourceVersion)",
          "url": "${target}",
          "scanConfig": {
              "scanType": "${scanConfig?.scanType || 'web_app_scan'}",
              "modules": ${JSON.stringify(scanConfig?.modules || ['web_scan', 'vulnerability_scan'])}
          }
      }

      response = requests.post(
          f"{api_url}/api/ci/webhook",
          headers={
              "X-API-Token": token,
              "Content-Type": "application/json"
          },
          json=payload
      )
      response.raise_for_status()
      result = response.json()
      scan_id = result['jobId']
      
      print(f"Scan started: {scan_id}")
      
      # Wait for completion
      max_attempts = 60
      for i in range(max_attempts):
          time.sleep(30)
          status_response = requests.get(
              f"{api_url}/api/scans/{scan_id}/status",
              headers={"X-API-Token": token}
          )
          status = status_response.json()
          
          if status['status'] == 'completed':
              summary_response = requests.get(
                  f"{api_url}/api/scans/{scan_id}/summary",
                  headers={"X-API-Token": token}
              )
              summary = summary_response.json()
              
              print(f"Scan complete. Critical: {summary['criticalCount']}, High: {summary['highCount']}")
              
              if summary['criticalCount'] > 0 or summary['highCount'] > 0:
                  print("##vso[task.logissue type=error]Security scan found critical or high severity issues!")
                  sys.exit(1)
              break
          elif status['status'] == 'failed':
              print("##vso[task.logissue type=error]Security scan failed!")
              sys.exit(1)
      else:
          print("##vso[task.logissue type=warning]Scan timeout")
          sys.exit(1)
      
      print("Security scan passed!")
`
}
