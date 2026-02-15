import { NextRequest, NextResponse } from "next/server"
import { headers } from "next/headers"
import { adminDb } from "@/lib/firebase-admin"
import { Redis } from "ioredis"

// Redis connection for rate limiting
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379")

// Rate limiting configuration
interface RateLimitConfig {
  windowMs: number // Time window in milliseconds
  maxRequests: number // Max requests per window
  keyPrefix: string // Redis key prefix
}

// Rate limit configurations by tier
const RATE_LIMITS: Record<string, Record<string, RateLimitConfig>> = {
  free: {
    default: { windowMs: 60000, maxRequests: 30, keyPrefix: "ratelimit:free" },
    scan: { windowMs: 60000, maxRequests: 5, keyPrefix: "ratelimit:free:scan" },
    api: { windowMs: 60000, maxRequests: 20, keyPrefix: "ratelimit:free:api" },
  },
  pro: {
    default: { windowMs: 60000, maxRequests: 300, keyPrefix: "ratelimit:pro" },
    scan: { windowMs: 60000, maxRequests: 30, keyPrefix: "ratelimit:pro:scan" },
    api: { windowMs: 60000, maxRequests: 100, keyPrefix: "ratelimit:pro:api" },
  },
  enterprise: {
    default: { windowMs: 60000, maxRequests: 1000, keyPrefix: "ratelimit:enterprise" },
    scan: { windowMs: 60000, maxRequests: 100, keyPrefix: "ratelimit:enterprise:scan" },
    api: { windowMs: 60000, maxRequests: 500, keyPrefix: "ratelimit:enterprise:api" },
  },
}

// Rate limit result
interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetTime: number
  retryAfter?: number
}

// Rate limiting service
export class RateLimiter {
  /**
   * Check if request is within rate limit
   */
  static async checkLimit(
    tenantId: string,
    tier: string,
    endpoint: string,
    identifier?: string
  ): Promise<RateLimitResult> {
    const config = this.getConfig(tier, endpoint)
    const key = this.buildKey(config.keyPrefix, tenantId, identifier)
    
    const now = Date.now()
    const windowStart = now - config.windowMs
    
    // Use Redis sorted set for sliding window
    const pipeline = redis.pipeline()
    
    // Remove old entries
    pipeline.zremrangebyscore(key, 0, windowStart)
    
    // Count current entries
    pipeline.zcard(key)
    
    // Add current request
    pipeline.zadd(key, now, `${now}-${Math.random()}`)
    
    // Set expiry on the key
    pipeline.pexpire(key, config.windowMs)
    
    const results = await pipeline.exec()
    const currentCount = results?.[1]?.[1] as number || 0
    
    const remaining = Math.max(0, config.maxRequests - currentCount - 1)
    const allowed = currentCount < config.maxRequests
    const resetTime = now + config.windowMs
    
    if (!allowed) {
      // Log rate limit exceeded
      await this.logRateLimitEvent(tenantId, endpoint, tier, currentCount)
    }
    
    return {
      allowed,
      limit: config.maxRequests,
      remaining,
      resetTime,
      retryAfter: allowed ? undefined : Math.ceil(config.windowMs / 1000),
    }
  }
  
  /**
   * Get rate limit headers for response
   */
  static getHeaders(result: RateLimitResult): Record<string, string> {
    return {
      "X-RateLimit-Limit": String(result.limit),
      "X-RateLimit-Remaining": String(result.remaining),
      "X-RateLimit-Reset": String(Math.ceil(result.resetTime / 1000)),
      ...(result.retryAfter && { "Retry-After": String(result.retryAfter) }),
    }
  }
  
  private static getConfig(tier: string, endpoint: string): RateLimitConfig {
    const tierLimits = RATE_LIMITS[tier] || RATE_LIMITS.free
    return tierLimits[endpoint] || tierLimits.default
  }
  
  private static buildKey(prefix: string, tenantId: string, identifier?: string): string {
    return identifier 
      ? `${prefix}:${tenantId}:${identifier}`
      : `${prefix}:${tenantId}`
  }
  
  private static async logRateLimitEvent(
    tenantId: string,
    endpoint: string,
    tier: string,
    count: number
  ) {
    await adminDb().collection("audit_logs").add({
      tenantId,
      eventCategory: "security",
      eventAction: "rate_limit_exceeded",
      actorType: "system",
      resourceType: "api",
      severity: "warning",
      metadata: {
        endpoint,
        tier,
        requestCount: count,
      },
      createdAt: new Date(),
    })
  }
}

// Middleware for rate limiting
export function withRateLimit(
  endpoint: string,
  identifierFn?: (req: NextRequest) => string
) {
  return (
    handler: (req: NextRequest, context: any) => Promise<NextResponse>
  ) => {
    return async (req: NextRequest, context: any) => {
      const tenantId = context.tenantId
      const tier = context.subscription?.tier || "free"
      
      const identifier = identifierFn?.(req)
      const result = await RateLimiter.checkLimit(tenantId, tier, endpoint, identifier)
      
      if (!result.allowed) {
        const response = NextResponse.json(
          {
            error: "Rate limit exceeded",
            retryAfter: result.retryAfter,
          },
          { status: 429 }
        )
        
        // Add rate limit headers
        const headers = RateLimiter.getHeaders(result)
        Object.entries(headers).forEach(([key, value]) => {
          if (value) response.headers.set(key, value)
        })
        
        return response
      }
      
      const response = await handler(req, context)
      
      // Add rate limit headers to successful responses
      const rateHeaders = RateLimiter.getHeaders(result)
      Object.entries(rateHeaders).forEach(([key, value]) => {
        if (value) response.headers.set(key, value)
      })
      
      return response
    }
  }
}

// WAF-style security checks
export class SecurityMiddleware {
  /**
   * Check for suspicious patterns in request
   */
  static async checkRequest(req: NextRequest): Promise<{ allowed: boolean; reason?: string }> {
    const url = req.url
    const body = await req.text().catch(() => "")
    
    // Check for SQL injection patterns
    const sqlPatterns = [
      /(\%27)|(\')|(\-\-)|(\%23)|(#)/i,
      /((\%3D)|(=))[^\n]*((\%27)|(\')|(\-\-)|(\%3B)|(;))/i,
      /\w*((\%27)|(\'))((\%6F)|o|(\%4F))((\%72)|r|(\%52))/i,
      /((\%27)|(\'))union/i,
      /exec(\s|\+)+(s|x)p\w+/i,
    ]
    
    for (const pattern of sqlPatterns) {
      if (pattern.test(url) || pattern.test(body)) {
        return { allowed: false, reason: "Potential SQL injection detected" }
      }
    }
    
    // Check for XSS patterns
    const xssPatterns = [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
    ]
    
    for (const pattern of xssPatterns) {
      if (pattern.test(url) || pattern.test(body)) {
        return { allowed: false, reason: "Potential XSS detected" }
      }
    }
    
    // Check for path traversal
    if (/\.\.\/|\.\.\\|%2e%2e%2f|%2e%2e\//i.test(url)) {
      return { allowed: false, reason: "Path traversal attempt detected" }
    }
    
    // Check for command injection
    const cmdPatterns = [
      /;.*\b(sh|bash|cmd|powershell|python|ruby|perl)\b/i,
      /\|\s*\b(sh|bash|cmd|powershell)\b/i,
      /`.*`/,
      /\$\(.*\)/,
    ]
    
    for (const pattern of cmdPatterns) {
      if (pattern.test(body)) {
        return { allowed: false, reason: "Potential command injection detected" }
      }
    }
    
    return { allowed: true }
  }
  
  /**
   * Validate Content-Type
   */
  static validateContentType(req: NextRequest, allowedTypes: string[]): boolean {
    const contentType = req.headers.get("content-type") || ""
    return allowedTypes.some((type) => contentType.includes(type))
  }
  
  /**
   * Check request size
   */
  static checkRequestSize(req: NextRequest, maxBytes: number): boolean {
    const contentLength = parseInt(req.headers.get("content-length") || "0", 10)
    return contentLength <= maxBytes
  }
}

// Audit logging middleware
export async function auditLog(
  req: NextRequest,
  context: any,
  event: {
    category: string
    action: string
    resourceType: string
    resourceId?: string
    metadata?: Record<string, any>
    severity?: "debug" | "info" | "warning" | "error" | "critical"
  }
) {
  const requestHeaders = await headers()
  
  await adminDb().collection("audit_logs").add({
    tenantId: context.tenantId,
    actorId: context.userId,
    actorType: context.userId ? "user" : "api_token",
    actorEmail: context.userProfile?.email,
    eventCategory: event.category,
    eventAction: event.action,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    ipAddress: requestHeaders.get("x-forwarded-for") || "unknown",
    userAgent: requestHeaders.get("user-agent"),
    requestId: requestHeaders.get("x-request-id"),
    metadata: {
      ...event.metadata,
      path: req.nextUrl.pathname,
      method: req.method,
    },
    severity: event.severity || "info",
    createdAt: new Date(),
  })
}

// Combined security middleware
export function withSecurity(
  options: {
    rateLimit?: { endpoint: string; identifierFn?: (req: NextRequest) => string }
    maxBodySize?: number
    allowedContentTypes?: string[]
  } = {}
) {
  return (
    handler: (req: NextRequest, context: any) => Promise<NextResponse>
  ) => {
    return async (req: NextRequest, context: any) => {
      // Security checks
      const securityCheck = await SecurityMiddleware.checkRequest(req)
      if (!securityCheck.allowed) {
        // Log security event
        await auditLog(req, context, {
          category: "security",
          action: "request_blocked",
          resourceType: "api",
          severity: "warning",
          metadata: { reason: securityCheck.reason },
        })
        
        return NextResponse.json(
          { error: "Request blocked", reason: securityCheck.reason },
          { status: 403 }
        )
      }
      
      // Content-Type validation
      if (options.allowedContentTypes && req.method !== "GET") {
        if (!SecurityMiddleware.validateContentType(req, options.allowedContentTypes)) {
          return NextResponse.json(
            { error: "Invalid Content-Type" },
            { status: 415 }
          )
        }
      }
      
      // Body size check
      if (options.maxBodySize) {
        if (!SecurityMiddleware.checkRequestSize(req, options.maxBodySize)) {
          return NextResponse.json(
            { error: "Request body too large" },
            { status: 413 }
          )
        }
      }
      
      // Apply rate limiting if configured
      if (options.rateLimit) {
        const rateLimitHandler = withRateLimit(
          options.rateLimit.endpoint,
          options.rateLimit.identifierFn
        )(handler)
        return rateLimitHandler(req, context)
      }
      
      return handler(req, context)
    }
  }
}
