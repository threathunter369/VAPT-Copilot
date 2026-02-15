from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import subprocess
import json
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Bug Bounty Tools API")

# ✅ SECURITY: Restrict CORS to specific origins
# In production, set ALLOWED_ORIGINS environment variable
import os
allowed_origins_str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [origin.strip() for origin in allowed_origins_str.split(",")]

# Allow CORS for specified origins only
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,  # ✅ Specific origins only
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],  # ✅ Specific methods
    allow_headers=["Content-Type", "Authorization"],  # ✅ Specific headers
    max_age=3600,  # Cache preflight requests for 1 hour
)

class ScanRequest(BaseModel):
    target: str

class ToolResponse(BaseModel):
    tool: str
    target: str
    status: str
    results: list[str]
    count: int
    error: str = None

def run_docker_tool(tool_name: str, docker_args: list[str]) -> ToolResponse:
    logger.info(f"Running {tool_name} with args: {docker_args}")
    
    # Base docker command
    # Assuming the image is named 'bugbounty-tools'
    cmd = ["docker", "run", "--rm", "bugbounty-tools"] + docker_args
    
    try:
        process = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=300 # 5 minute timeout
        )
        
        output_lines = []
        if process.stdout:
            output_lines = [line.strip() for line in process.stdout.splitlines() if line.strip()]
            
        error_msg = None
        if process.returncode != 0:
            error_msg = process.stderr if process.stderr else "Unknown error"
            logger.error(f"Tool {tool_name} failed: {error_msg}")
            
        return ToolResponse(
            tool=tool_name,
            target=docker_args[-2] if len(docker_args) >= 2 else "unknown", # Rough guess
            status="completed" if process.returncode == 0 else "failed",
            results=output_lines,
            count=len(output_lines),
            error=error_msg
        )
        
    except subprocess.TimeoutExpired:
        logger.error(f"Tool {tool_name} timed out")
        return ToolResponse(
            tool=tool_name,
            target="unknown",
            status="timeout",
            results=[],
            count=0,
            error="Execution timed out"
        )
    except Exception as e:
        logger.exception(f"Exception running tool {tool_name}")
        return ToolResponse(
            tool=tool_name,
            target="unknown",
            status="error",
            results=[],
            count=0,
            error=str(e)
        )

@app.post("/api/scan/subfinder", response_model=ToolResponse)
def run_subfinder(req: ScanRequest):
    # subfinder -d target -silent
    return run_docker_tool("Subfinder", ["subfinder", "-d", req.target, "-silent"])

@app.post("/api/scan/httpx", response_model=ToolResponse)
def run_httpx(req: ScanRequest):
    # echo target | httpx -silent ...
    # Running piping inside docker run is tricky with array syntax.
    # Best to use /bin/bash -c "echo target | httpx ..."
    command_str = f"echo {req.target} | httpx -silent -title -tech-detect -status-code"
    return run_docker_tool("httpx", ["/bin/bash", "-c", command_str])

@app.post("/api/scan/katana", response_model=ToolResponse)
def run_katana(req: ScanRequest):
    return run_docker_tool("Katana", ["katana", "-u", req.target, "-silent"])

@app.post("/api/scan/nuclei", response_model=ToolResponse)
def run_nuclei(req: ScanRequest):
    # Ensure templates are available or downloaded.
    # The container might need to update templates first or have them baked in.
    return run_docker_tool("Nuclei", ["nuclei", "-u", req.target, "-silent"])

@app.post("/api/scan/naabu", response_model=ToolResponse)
def run_naabu(req: ScanRequest):
    return run_docker_tool("Naabu", ["naabu", "-host", req.target, "-silent"])

@app.post("/api/scan/gau", response_model=ToolResponse)
def run_gau(req: ScanRequest):
    return run_docker_tool("GAU", ["gau", req.target])

@app.post("/api/scan/amass", response_model=ToolResponse)
def run_amass(req: ScanRequest):
    return run_docker_tool("Amass", ["amass", "enum", "-d", req.target, "-passive"])

@app.post("/api/scan/waybackurls", response_model=ToolResponse)
def run_waybackurls(req: ScanRequest):
    command_str = f"echo {req.target} | waybackurls"
    return run_docker_tool("Waybackurls", ["/bin/bash", "-c", command_str])

@app.post("/api/scan/spiderfoot", response_model=ToolResponse)
def run_spiderfoot(req: ScanRequest):
    # Spiderfoot CLI usually requires -s target. 
    # Using the venv python
    return run_docker_tool("SpiderFoot", ["/opt/spiderfoot/venv/bin/python3", "/opt/spiderfoot/sf.py", "-s", req.target, "-q"])

@app.post("/api/scan/shodan", response_model=ToolResponse)
def run_shodan(req: ScanRequest):
    # Requires an API key to be init, assuming it might be passed or pre-configured. 
    # For now, just running the search.
    return run_docker_tool("Shodan", ["shodan", "search", req.target, "--fields", "ip_str,port,org,hostnames"])

@app.post("/api/scan/gobuster", response_model=ToolResponse)
def run_gobuster(req: ScanRequest):
    # Needs a wordlist. Using a common default if available, or just a small built-in one.
    # We will assume a wordlist exists or use a small generated on fly, or fail gracefully.
    # For this implementation, we assume a standard wordlist path /usr/share/wordlists/dirb/common.txt (installed by some base tools)
    # or we can try to use a simple mode. 
    # Let's assume the user knows Gobuster needs a wordlist, but for now we hardcode a common one if it existed, 
    # or just use DNS mode which is easier without a file wordlist? No, dns needs wordlist too.
    # We'll try dir mode with a hypothetical wordlist, but best to be safe.
    # If the container has seclists, great. If not, this might fail.
    # Let's try to pass a simpler check or just basic dns.
    return run_docker_tool("Gobuster", ["gobuster", "dir", "-u", req.target, "-w", "/usr/share/wordlists/dirb/common.txt", "--no-error"])

@app.post("/api/scan/gitleaks", response_model=ToolResponse)
def run_gitleaks(req: ScanRequest):
    return run_docker_tool("Gitleaks", ["gitleaks", "detect", "--source", req.target, "--verbose", "--no-git"])

@app.post("/api/scan/nmap", response_model=ToolResponse)
def run_nmap(req: ScanRequest):
    return run_docker_tool("Nmap", ["nmap", "-sV", req.target])

@app.post("/api/scan/trufflehog", response_model=ToolResponse)
def run_trufflehog(req: ScanRequest):
    return run_docker_tool("TruffleHog", ["trufflehog", "git", req.target, "--json"])

@app.post("/api/scan/secretfinder", response_model=ToolResponse)
def run_secretfinder(req: ScanRequest):
    return run_docker_tool("SecretFinder", ["/opt/secretfinder/venv/bin/python3", "/opt/secretfinder/SecretFinder.py", "-i", req.target, "-o", "cli"])

@app.post("/api/scan/rustscan", response_model=ToolResponse)
def run_rustscan(req: ScanRequest):
    return run_docker_tool("Rustscan", ["rustscan", "-a", req.target, "--", "-sV"])

@app.post("/api/scan/dirbuster", response_model=ToolResponse)
def run_dirbuster(req: ScanRequest):
    # Dirbuster is GUI mostly, trying headless if possible or falling back to simple java run
    # Often executed as java -jar DirBuster...
    # We might just skip real dirbuster and recommend gobuster, but let's try.
    # If standard dirbuster, it might not have a CLI-friendly output easily without configuration.
    # We will attempt to run it or return a "Use Gobuster" message if it fails.
    # Actually, let's substitute with a compatible CLI call if needed, but for now:
    return run_docker_tool("Dirbuster", ["java", "-jar", "/opt/dirbuster/DirBuster-1.0-RC1.jar", "-h", req.target, "-l", "/usr/share/wordlists/dirb/common.txt", "-r", "report.txt"])

@app.post("/api/scan/wfuzz", response_model=ToolResponse)
def run_wfuzz(req: ScanRequest):
    return run_docker_tool("Wfuzz", ["wfuzz", "-c", "-z", "file,/usr/share/wordlists/dirb/common.txt", "--hc", "404", f"{req.target}/FUZZ"])

@app.post("/api/scan/feroxbuster", response_model=ToolResponse)
def run_feroxbuster(req: ScanRequest):
    return run_docker_tool("Feroxbuster", ["feroxbuster", "--url", req.target, "--silent"])

@app.post("/api/scan/ffuf", response_model=ToolResponse)
def run_ffuf(req: ScanRequest):
    return run_docker_tool("FFUF", ["ffuf", "-u", f"{req.target}/FUZZ", "-w", "/usr/share/wordlists/dirb/common.txt", "-mc", "200,301"])

@app.post("/api/scan/wpscan", response_model=ToolResponse)
def run_wpscan(req: ScanRequest):
    return run_docker_tool("Wpscan", ["wpscan", "--url", req.target, "--no-update", "--random-user-agent"])

@app.post("/api/scan/cmseek", response_model=ToolResponse)
def run_cmseek(req: ScanRequest):
    return run_docker_tool("CMSeek", ["/opt/cmseek/venv/bin/python3", "/opt/cmseek/cmseek.py", "-u", req.target, "--batch"])

@app.post("/api/scan/whatweb", response_model=ToolResponse)
def run_whatweb(req: ScanRequest):
    return run_docker_tool("Whatweb", ["whatweb", req.target])

@app.post("/api/scan/sqlmap", response_model=ToolResponse)
def run_sqlmap(req: ScanRequest):
    return run_docker_tool("SQLMap", ["python3", "/opt/sqlmap/sqlmap.py", "-u", req.target, "--batch", "--random-agent", "--dbs"])

@app.post("/api/scan/ghauri", response_model=ToolResponse)
def run_ghauri(req: ScanRequest):
    return run_docker_tool("Ghauri", ["/opt/ghauri/venv/bin/python3", "/opt/ghauri/ghauri.py", "-u", req.target, "--batch"])

@app.post("/api/scan/xsstrike", response_model=ToolResponse)
def run_xsstrike(req: ScanRequest):
    return run_docker_tool("XSStrike", ["/opt/xsstrike/venv/bin/python3", "/opt/xsstrike/xsstrike.py", "-u", req.target])

@app.post("/api/scan/dalfox", response_model=ToolResponse)
def run_dalfox(req: ScanRequest):
    return run_docker_tool("Dalfox", ["dalfox", "url", req.target])

@app.post("/api/scan/hashcat", response_model=ToolResponse)
def run_hashcat(req: ScanRequest):
    # Hashcat typically needs a hash and a mode. 
    # req.target might be the hash here?
    # Let's assume req.target is the HASH.
    # Minimal example: hashcat -m 0 hash
    return run_docker_tool("Hashcat", ["hashcat", "-m", "0", req.target, "--show"])

@app.get("/health")
def health_check():
    return {"status": "ok"}
