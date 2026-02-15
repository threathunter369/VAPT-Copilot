const fs = require('fs');

const GATEWAY_URL = 'http://localhost:4000';

async function testEndpoints() {
    console.log("Starting verification of new SaaS features...");

    // Helper for requests
    const post = async (endpoint, body) => {
        try {
            const res = await fetch(`${GATEWAY_URL}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            const data = await res.json();
            return { status: res.status, data };
        } catch (e) {
            return { error: e.message };
        }
    };

    const get = async (endpoint) => {
        try {
            const res = await fetch(`${GATEWAY_URL}${endpoint}`);
            const data = await res.json();
            return { status: res.status, data };
        } catch (e) {
            return { error: e.message };
        }
    };

    // 1. Test AI Auto-Remediation
    console.log("\nTesting AI Auto-Remediation...");
    const rem = await post('/api/remediate', { vulnerability: "SQL Injection", target: "example.com" });
    console.log(rem.data ? "✅ Remediation Response:" : "❌ Failed:", rem.data || rem.error);

    // 2. Test Fast Scans
    console.log("\nTesting Fast Scans...");
    const fast = await post('/api/scan/fast', { target: "example.com" });
    console.log(fast.data ? "✅ Fast Scan Response:" : "❌ Failed:", fast.data || fast.error);

    // 3. Test Real-Time Guard
    console.log("\nTesting Real-Time Guard...");
    await post('/api/guard/activate', { active: true });
    const guard = await get('/api/guard/status');
    console.log(guard.data ? "✅ Guard Status:" : "❌ Failed:", guard.data || guard.error);

    // 4. Test Professional Reporting (PDF)
    console.log("\nTesting Professional Reporting...");
    try {
        const res = await fetch(`${GATEWAY_URL}/api/reports/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scanId: "test-123", type: "executive" })
        });
        if (res.status === 200) {
            const blob = await res.blob();
            console.log("✅ Report generation successful. Size:", blob.size);
        } else {
            console.error("❌ Report generation failed:", res.status);
        }
    } catch (e) {
        console.error("❌ Report Generation Error:", e.message);
    }

    // 5. Test Smart Alerts
    console.log("\nTesting Smart Alerts...");
    const alert = await post('/api/alerts/send', { channel: "slack", message: "Critical vuln!", severity: "high" });
    console.log(alert.data ? "✅ Alert Response:" : "❌ Failed:", alert.data || alert.error);

    // 6. Test Sensitive Data Shield
    console.log("\nTesting Sensitive Data Shield (Should Fail)...");
    const shield = await post('/api/scan/fast', { target: "example.com", dummy_data: "AKIAIOSFODNN7EXAMPLE" });
    if (shield.status === 403) {
        console.log("✅ Shield correctly blocked sensitive data:", shield.data);
    } else {
        console.error("❌ Shield Failed to block! Status:", shield.status);
    }
}

testEndpoints();
