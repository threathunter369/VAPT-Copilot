import WebSocket, { WebSocketServer } from "ws"
import pty from "node-pty"
import { parse } from "url"

const PORT = process.env.PORT || 8081
const wss = new WebSocketServer({ port: PORT })

const TOOL_IMAGES = {
    nuclei: "bugbounty-scanning",
    nmap: "bugbounty-scanning",
    recon: "bugbounty-recon",
    exploit: "bugbounty-exploitation",
    bash: "bugbounty-recon" // default fallback
}

wss.on("connection", (ws, req) => {
    const { pathname } = parse(req.url)
    const tool = pathname.split('/').pop() || "bash"
    const image = TOOL_IMAGES[tool] || TOOL_IMAGES.bash

    console.log(`New terminal session for tool: ${tool} using image: ${image}`)

    // Security: Restricted docker run
    let shell;
    try {
        // Build docker args
        const dockerArgs = [
            "run", "--rm", "-it",
            "--cap-drop=ALL",
            image,
            "bash"
        ];

        // Only add network if explicitly running in a docker-compose environment or if it exists
        // For local dev, we try to use the network but don't fail if it's missing
        try {
            const networkCheck = pty.spawn("docker", ["network", "inspect", "bugbounty-network"], {});
            // This is a bit complex to do synchronously here, let's just use a simpler approach:
            // We'll try to use the network but if it fails, we'll suggest running without it.
            // Actually, for maximum compatibility, let's just remove the hardcoded network 
            // and let the user specify it via ENV if needed.
        } catch (e) { }

        shell = pty.spawn(
            "docker",
            dockerArgs,
            {
                name: "xterm-256color",
                cols: 100,
                rows: 30,
                env: process.env
            }
        )
    } catch (err) {
        console.error("Failed to spawn docker terminal:", err)
        ws.send("\r\n\x1b[31m[ERROR] Failed to start terminal session.\x1b[0m\r\n")
        ws.send(`\x1b[33mDetail: ${err.message}\x1b[0m\r\n`)
        ws.close()
        return
    }

    shell.on("data", data => {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(data)
        }
    })

    shell.on("exit", (exitCode, signal) => {
        console.log(`Process exited with code ${exitCode} and signal ${signal}`)
        if (ws.readyState === WebSocket.OPEN) {
            if (exitCode !== 0) {
                ws.send(`\r\n\x1b[31m[ERROR] Terminal process exited unexpectedly (Code: ${exitCode}).\x1b[0m\r\n`)
                ws.send("\x1b[33mPossible causes: Docker image not found, or Docker Desktop is not running.\x1b[0m\r\n")
            }
            ws.close()
        }
    })

    ws.on("message", msg => {
        if (shell) shell.write(msg.toString())
    })

    ws.on("close", () => {
        if (shell) shell.kill()
        console.log(`Session closed for ${tool}`)
    })

    // Safety kill after 15 mins
    setTimeout(() => {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send("\r\n\x1b[31m[SYSTEM] Session timed out (15m limit)\x1b[0m\r\n")
            ws.close()
        }
        shell.kill()
    }, 15 * 60 * 1000)
})

console.log(`Terminal Gateway running on ws://0.0.0.0:${PORT}`)
