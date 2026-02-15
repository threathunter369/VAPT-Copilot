#!/usr/bin/env python3
"""
Installation script for bug bounty tools
This script helps install the required tools for the bug bounty platform
"""

import subprocess
import sys
import os

def run_command(command, description):
    """Run a shell command and handle errors"""
    print(f"Installing {description}...")
    try:
        result = subprocess.run(command, shell=True, check=True, capture_output=True, text=True)
        print(f"✓ {description} installed successfully")
        return True
    except subprocess.CalledProcessError as e:
        print(f"✗ Failed to install {description}: {e}")
        print(f"Error output: {e.stderr}")
        return False

def install_go_tools():
    """Install Go-based tools"""
    go_tools = [
        ("go install -v github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest", "Subfinder"),
        ("go install -v github.com/projectdiscovery/httpx/cmd/httpx@latest", "httpx"),
        ("go install -v github.com/projectdiscovery/naabu/v2/cmd/naabu@latest", "Naabu"),
        ("go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest", "Nuclei"),
        ("go install github.com/lc/gau/v2/cmd/gau@latest", "GAU"),
        ("go install github.com/projectdiscovery/katana/cmd/katana@latest", "Katana"),
        ("go install github.com/tomnomnom/waybackurls@latest", "Waybackurls"),
        ("go install github.com/tomnomnom/unfurl@latest", "Unfurl"),
        ("go install github.com/ffuf/ffuf@latest", "Ffuf"),
    ]
    
    print("Installing Go-based tools...")
    for command, name in go_tools:
        run_command(command, name)

def install_python_tools():
    """Install Python-based tools"""
    python_tools = [
        ("git clone https://github.com/sqlmapproject/sqlmap.git /opt/sqlmap", "SQLMap"),
        ("git clone https://github.com/s0md3v/XSStrike.git /opt/XSStrike", "XSStrike"),
        ("git clone https://github.com/ticarpi/jwt_tool.git /opt/jwt_tool", "JWT Tool"),
    ]
    
    print("Installing Python-based tools...")
    for command, name in python_tools:
        run_command(command, name)
    
    # Install Python dependencies for tools
    run_command("pip3 install -r /opt/XSStrike/requirements.txt", "XSStrike dependencies")
    run_command("pip3 install -r /opt/jwt_tool/requirements.txt", "JWT Tool dependencies")

def install_other_tools():
    """Install other tools"""
    other_tools = [
        ("apt update && apt install -y gobuster", "Gobuster"),
        ("wget https://github.com/epi052/feroxbuster/releases/latest/download/feroxbuster_amd64.deb.zip -O /tmp/feroxbuster.zip && unzip /tmp/feroxbuster.zip -d /tmp && dpkg -i /tmp/feroxbuster_*.deb", "Feroxbuster"),
        ("git clone https://github.com/assetnote/kiterunner.git /opt/kiterunner && cd /opt/kiterunner && make build", "Kiterunner"),
    ]
    
    print("Installing other tools...")
    for command, name in other_tools:
        run_command(command, name)

def setup_wordlists():
    """Setup common wordlists"""
    wordlist_commands = [
        ("apt install -y seclists", "SecLists wordlists"),
        ("apt install -y dirb", "Dirb wordlists"),
        ("apt install -y dirbuster", "DirBuster wordlists"),
    ]
    
    print("Setting up wordlists...")
    for command, name in wordlist_commands:
        run_command(command, name)

def main():
    """Main installation function"""
    print("Bug Bounty Tools Installation Script")
    print("=" * 40)
    
    # Check if running as root
    if os.geteuid() != 0:
        print("This script requires root privileges. Please run with sudo.")
        sys.exit(1)
    
    # Check if Go is installed
    try:
        subprocess.run(["go", "version"], check=True, capture_output=True)
        print("✓ Go is installed")
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("✗ Go is not installed. Please install Go first.")
        print("Visit: https://golang.org/doc/install")
        sys.exit(1)
    
    # Install tools
    install_go_tools()
    install_python_tools()
    install_other_tools()
    setup_wordlists()
    
    print("\n" + "=" * 40)
    print("Installation completed!")
    print("Note: Some tools may require additional configuration.")
    print("Please check the documentation for each tool.")

if __name__ == "__main__":
    main()
