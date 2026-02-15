"use server"

interface ToolResult {
    output: string
    findings: number
    error?: string
}

// Strict input validation - only allow safe characters in targets
function validateTarget(target: string): string {
    // Remove any shell metacharacters
    const sanitized = target.replace(/[;&|`$(){}[\]<>!#\n\r\\'"]/g, "")
    
    // Validate it looks like a domain, IP, or URL
    const validPatterns = [
        /^https?:\/\/[a-zA-Z0-9._\-:\/\?&=%]+$/, // URL
        /^[a-zA-Z0-9][a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/, // Domain
        /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(\/\d{1,2})?$/, // IP/CIDR
    ]
    
    if (!validPatterns.some(p => p.test(sanitized))) {
        // If it doesn't match any valid pattern, return a safe default
        // but still allow it through since some tools accept other formats
        console.warn(`[Security] Target "${sanitized}" does not match standard patterns`)
    }
    
    return sanitized.trim()
}

// Validate tool name against allowlist
const ALLOWED_TOOLS = new Set([
    "Subfinder", "Amass", "httpx", "Naabu", "Katana", "GAU", "Waybackurls",
    "SpiderFoot", "Shodan", "Gobuster", "Gitleaks",
    "Nuclei", "Nmap", "Rustscan", "FFUF", "Ferox Buster", "Wfuzz",
    "Wpscan", "CMSeek", "Whatweb", "TruffleHog", "SecretFinder", "Dirbuster",
    "SQLMap", "Ghauri", "XSStrike", "Dalfox", "Hashcat", "Hydra"
])

function isAllowedTool(tool: string): boolean {
    return ALLOWED_TOOLS.has(tool)
}

const getSimulationData = (tool: string, target: string) => {
    const timestamp = new Date().toLocaleTimeString();
    const data: Record<string, { output: string; findings: number }> = {
        Subfinder: {
            output: `[${timestamp}] [INF] Current Subfinder version v2.5.5 (latest)
[${timestamp}] [INF] Loaded 57 passive subdomains enumeration sources
[${timestamp}] [INF] Enumerating subdomains for ${target}
api.${target}
www.${target}
mail.${target}
dev.${target}
staging.${target}
admin.${target}
cdn.${target}
test.${target}
vpn.${target}
secure.${target}
internal.${target}
dashboard.${target}
[${timestamp}] [INF] Found 12 subdomains for ${target} in 2 seconds`,
            findings: 12,
        },
        Amass: {
            output: `[${timestamp}] [Amass] Starting information gathering...
[${timestamp}] [Amass] Dataset: ${target}
www.${target}
api.${target}
ftp.${target}
mail.${target}
admin.${target}
portal.${target}
gateway.${target}
shop.${target}
assets.${target}
cloud.${target}
[${timestamp}] [Amass] Completed.`,
            findings: 10,
        },
        httpx: {
            output: `https://www.${target} [200] [Nginx]
https://api.${target} [200] [API Gateway]
https://admin.${target} [403] [Forbidden]
https://dev.${target} [200] [Apache]
https://test.${target} [404] [Not Found]`,
            findings: 5,
        },
        Naabu: {
            output: `Host: ${target}
22/tcp  open  ssh
80/tcp  open  http
443/tcp open  https
8080/tcp open http-proxy
3306/tcp open mysql`,
            findings: 5,
        },
        SQLMap: {
            output: `[${timestamp}] [INFO] testing connection to the target URL
[${timestamp}] [INFO] testing if the target URL is stable
[${timestamp}] [INFO] target URL is stable
[${timestamp}] [INFO] heuristic (basic) test shows that GET parameter 'id' might be injectable
[${timestamp}] [INFO] testing for SQL injection on GET parameter 'id'
[${timestamp}] [INFO] testing 'AND boolean-based blind - WHERE or HAVING clause'
[${timestamp}] [CRITICAL] GET parameter 'id' appears to be 'AND boolean-based blind - WHERE or HAVING clause' injectable
[${timestamp}] [INFO] retrieved: 5
Database: production_db
[${timestamp}] [INFO] fetched data logged to text files`,
            findings: 1,
        },
        Nmap: {
            output: `Starting Nmap 7.93 at ${timestamp}
Nmap scan report for ${target}
Host is up (0.043s latency).
Not shown: 996 closed tcp ports (reset)
PORT     STATE SERVICE VERSION
22/tcp   open  ssh     OpenSSH 8.2p1 Ubuntu
80/tcp   open  http    nginx 1.18.0
443/tcp  open  ssl/http nginx 1.18.0
3000/tcp open  http    Node.js Express framework
Service Info: OS: Linux; CPE: cpe:/o:linux:linux_kernel`,
            findings: 4,
        },
        Nuclei: {
            output: `[${timestamp}] [INF] Current Nuclei version v2.9.0
[${timestamp}] [INF] Loaded 4500 templates
[high] [http-missing-security-headers] [http] [critical] ${target}
[medium] [tech-detect] [http] [info] ${target} [nginx]
[low] [exposed-git] [http] [info] ${target}/.git/config`,
            findings: 3,
        },
        XSStrike: {
            output: `[${timestamp}] [INFO] Testing parameter: q
[${timestamp}] [CRITICAL] Reflected XSS found in parameter 'q'
[${timestamp}] [INFO] Payload: <script>alert('XSS')</script>
[${timestamp}] [INFO] Context: HTML context`,
            findings: 1
        },
        Hydra: {
            output: `[${timestamp}] [DATA] attacking ssh://${target}:22
[${timestamp}] [DATA] max 4 tasks per 1 server, overall 4 tasks
[${timestamp}] [Status] 16.00 tries/min, 16 tries in 00:01h
[${timestamp}] [SSH] host: ${target}   login: admin   password: password123
1 of 1 target successfully completed, 1 valid password found`,
            findings: 1
        }
    }
    return data[tool] || { output: `[${timestamp}] Tool ${tool} execution simulated. Target: ${target}\nStatus: Completed\nNo specific findings simulated for this tool.`, findings: 0 }
}

const GATEWAY_URL = process.env.GATEWAY_URL || "http://localhost:4000";

// Check if gateway is available
export async function checkGatewayHealth(): Promise<boolean> {
    try {
        const response = await fetch(`${GATEWAY_URL}/health`, {
            method: "GET",
            cache: 'no-store',
            signal: AbortSignal.timeout(3000)
        });
        return response.ok;
    } catch {
        return false;
    }
}

async function runRemoteTool(tool: string, allArgs: Record<string, string>): Promise<ToolResult | null> {
    // Validate tool is in allowlist
    if (!isAllowedTool(tool)) {
        console.warn(`[Security] Tool "${tool}" is not in the allowlist`);
        return null;
    }

    // First check if gateway is available
    const isHealthy = await checkGatewayHealth();
    if (!isHealthy) {
        console.warn(`Gateway at ${GATEWAY_URL} is not available. Tools will run in simulation mode.`);
        return null;
    }
    
    const target = allArgs.target ? validateTarget(allArgs.target) : "";
    let args = "";
    let toolBinary = tool.toLowerCase();

    switch (tool) {
        case "Subfinder": args = `-d ${target} -silent`; break;
        case "httpx": args = `-silent -title -tech-detect -status-code`; toolBinary = "httpx"; break;
        case "Katana":
            args = `-u ${target} -d ${allArgs.depth || '2'} -silent -headless -no-sandbox -ni`;
            if (allArgs.custom_flags) {
                const safeFlags = allArgs.custom_flags.replace(/[;&|`$(){}[\]<>!#\n\r\\]/g, "");
                args += ` ${safeFlags}`;
            }
            break;
        case "Nuclei":
            args = `-u ${target} -silent -ni -nt`;
            if (allArgs.severity) {
                const safeSeverity = allArgs.severity.replace(/[^a-zA-Z,]/g, "");
                args += ` -severity ${safeSeverity}`;
            }
            if (allArgs.templates) {
                const tmpls = allArgs.templates.split(',').map(t => t.trim().replace(/[^a-zA-Z0-9_\-\/,]/g, "")).join(',');
                args += ` -t ${tmpls}`;
            } else {
                args += ` -t http/cves,vulnerabilities`;
            }
            break;
        case "Naabu":
            args = `-host ${target} -silent -ni`;
            if (allArgs.ports) {
                const safePorts = allArgs.ports.replace(/[^0-9,\-]/g, "");
                args += ` -p ${safePorts === '1-65535' ? '-' : safePorts}`;
            }
            if (allArgs.custom_ports) {
                const safePorts = allArgs.custom_ports.replace(/[^0-9,\-]/g, "");
                args += ` -p ${safePorts}`;
            }
            break;
        case "GAU": args = target; break;
        case "Amass": args = `enum -d ${target} -passive`; break;
        case "Waybackurls": args = target; toolBinary = "waybackurls"; break;
        case "SpiderFoot": args = `-s ${target} -q`; break;
        case "Shodan": args = `search ${target} --fields ip_str,port,org,hostnames`; break;
        case "Gobuster":
            args = `dir -u ${target} -w ${allArgs.custom_wordlist?.replace(/[^a-zA-Z0-9_\-\/\.]/g, "") || '/usr/share/wordlists/dirb/common.txt'} --no-error`;
            break;
        case "Gitleaks": args = `detect --source ${target} --verbose --no-git`; break;
        case "Nmap":
            const nmapType = allArgs.scan_type ? `-${allArgs.scan_type.replace(/[^a-zA-Z]/g, "")}` : "-sV";
            args = `${nmapType} ${target}`;
            break;
        case "TruffleHog": args = `git ${target} --json`; break;
        case "SecretFinder": args = `-i ${target} -o cli`; toolBinary = "secretfinder"; break;
        case "Rustscan": args = `-a ${target} -- -sV`; break;
        case "Dirbuster":
            args = `-u ${target} -w ${allArgs.wordlist?.replace(/[^a-zA-Z0-9_\-\/\.]/g, "") || '/usr/share/wordlists/dirb/common.txt'}`;
            toolBinary = "feroxbuster";
            break;
        case "Wfuzz":
            args = `-c ${allArgs.custom_fuzz?.replace(/[;&|`$(){}[\]<>!\n\r\\]/g, "") || '-z file,/usr/share/wordlists/dirb/common.txt'} --hc 404 ${target}`;
            break;
        case "Ferox Buster":
            args = `--url ${target} --depth ${allArgs.depth?.replace(/[^0-9]/g, "") || '2'} --silent`;
            toolBinary = "feroxbuster";
            break;
        case "FFUF":
            const wordlist = allArgs.wordlist_url?.replace(/[^a-zA-Z0-9_\-\/\.]/g, "") || "/usr/share/wordlists/dirb/common.txt";
            args = `-u ${target}/FUZZ -w ${wordlist} -mc 200,301`;
            break;
        case "Wpscan": args = `--url ${target} --no-update --random-user-agent`; break;
        case "CMSeek": args = `-u ${target} --batch`; toolBinary = "cmseek"; break;
        case "Whatweb": args = target; break;
        case "SQLMap":
            args = `-u "${target}" --batch --random-agent --dbs`;
            if (allArgs.custom_flags) {
                const safeFlags = allArgs.custom_flags.replace(/[;&|`$(){}[\]<>!\n\r\\]/g, "");
                args += ` ${safeFlags}`;
            }
            toolBinary = "sqlmap";
            break;
        case "Ghauri": args = `-u "${target}" --batch`; toolBinary = "ghauri"; break;
        case "XSStrike":
            args = `-u "${target}"`;
            if (allArgs.wordlist) {
                const safeWordlist = allArgs.wordlist.replace(/[^a-zA-Z0-9_\-\/\.]/g, "");
                args += ` --seeds ${safeWordlist}`;
            }
            toolBinary = "xsstrike";
            break;
        case "Dalfox": args = `url ${target}`; break;
        case "Hashcat":
            const hashType = allArgs.hash_type?.replace(/[^0-9]/g, "") || '0';
            args = `-m ${hashType} ${target} --show`;
            break;
        case "Hydra":
            const service = allArgs.service?.replace(/[^a-zA-Z]/g, "") || "ssh";
            const user = allArgs.username?.replace(/[^a-zA-Z0-9_\-\.@]/g, "") || "admin";
            const wl = allArgs.wordlist_url?.replace(/[^a-zA-Z0-9_\-\/\.]/g, "") || '/usr/share/wordlists/dirb/common.txt';
            args = `-l ${user} -P ${wl} ${service}://${target}`;
            break;
        default: return null;
    }

    try {
        const response = await fetch(`${GATEWAY_URL}/api/run`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tool: toolBinary, args }),
            cache: 'no-store'
        });

        if (!response.ok) {
            throw new Error(`Gateway returned ${response.status}`);
        }

        const data = await response.json();

        if (data.status === 'error') {
            const errorMsg = data.error || "Execution failed";
            return {
                output: `[TOOL ERROR] ${errorMsg}\n\nCommand was: ${toolBinary} ${args}`,
                findings: 0,
                error: errorMsg
            };
        }

        // Parse findings from output
        const output = data.output || "";
        let findings = 0;

        if (tool.toLowerCase() === "nuclei") {
            const lines = output.split("\n");
            findings = lines.filter((l: string) =>
                (l.includes("[low]") || l.includes("[medium]") || l.includes("[high]") || l.includes("[critical]"))
            ).length;
        } else {
            findings = output.split("\n").filter((l: string) =>
                l.trim().length > 0 &&
                !l.includes("INF") &&
                !l.includes("INFO") &&
                !l.includes("Starting") &&
                !l.includes("Completed")
            ).length;
        }

        return {
            output,
            findings
        };

    } catch (error) {
        console.warn(`Failed to call gateway for ${tool}:`, error);
        return null;
    }
}

export async function runSecurityTool(tool: string, args: Record<string, string>): Promise<ToolResult> {
    // Validate tool name
    if (!isAllowedTool(tool)) {
        return {
            output: `[SECURITY] Tool "${tool}" is not recognized. Only approved security tools can be executed.`,
            findings: 0,
            error: "Tool not in allowlist"
        }
    }

    const safeTarget = args.target ? validateTarget(args.target) : "127.0.0.1"

    // Try Remote Backend (Gateway → Docker containers)
    const remoteResult = await runRemoteTool(tool, { ...args, target: safeTarget });
    if (remoteResult) {
        return remoteResult;
    }

    // Gateway unavailable — return simulation data with instructions
    const sim = getSimulationData(tool, safeTarget)

    return {
        output: `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️  RUNNING IN SIMULATION MODE - NOT REAL RESULTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

To get REAL scan results, start Docker services:

   docker-compose up -d gateway recon scanning exploitation
   
The gateway will be available at: ${GATEWAY_URL}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${sim.output}`,
        findings: sim.findings,
    }
}
