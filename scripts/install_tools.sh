#!/bin/bash

# Bug Bounty Tools Installation Script
# This script installs all the required tools for the bug bounty platform

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}"
}

error() {
    echo -e "${RED}[ERROR] $1${NC}"
}

warning() {
    echo -e "${YELLOW}[WARNING] $1${NC}"
}

info() {
    echo -e "${BLUE}[INFO] $1${NC}"
}

# Check if running as root
check_root() {
    if [[ $EUID -eq 0 ]]; then
        warning "Running as root. This is not recommended for security reasons."
        read -p "Continue anyway? (y/N): " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi
}

# Update system packages
update_system() {
    log "Updating system packages..."
    sudo apt-get update -y
    sudo apt-get upgrade -y
    sudo apt-get install -y curl wget git build-essential
}

# Install Go
install_go() {
    log "Installing Go..."
    GO_VERSION="1.21.5"
    
    if command -v go &> /dev/null; then
        info "Go is already installed: $(go version)"
        return
    fi
    
    wget -q https://golang.org/dl/go${GO_VERSION}.linux-amd64.tar.gz
    sudo tar -C /usr/local -xzf go${GO_VERSION}.linux-amd64.tar.gz
    rm go${GO_VERSION}.linux-amd64.tar.gz
    
    # Add Go to PATH
    echo 'export PATH=$PATH:/usr/local/go/bin:$HOME/go/bin' >> ~/.bashrc
    export PATH=$PATH:/usr/local/go/bin:$HOME/go/bin
    
    log "Go installed successfully: $(go version)"
}

# Install Python and pip
install_python() {
    log "Installing Python and pip..."
    sudo apt-get install -y python3 python3-pip python3-dev python3-venv
    pip3 install --upgrade pip setuptools wheel
}

# Install Rust
install_rust() {
    log "Installing Rust..."
    if command -v cargo &> /dev/null; then
        info "Rust is already installed"
        return
    fi
    
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
    source ~/.cargo/env
    log "Rust installed successfully"
}

# Install Node.js
install_nodejs() {
    log "Installing Node.js..."
    curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
    sudo apt-get install -y nodejs
}

# Install Ruby
install_ruby() {
    log "Installing Ruby..."
    sudo apt-get install -y ruby ruby-dev
}

# Install system tools
install_system_tools() {
    log "Installing system security tools..."
    sudo apt-get install -y \
        nmap \
        masscan \
        nikto \
        dirb \
        dirbuster \
        wfuzz \
        hydra \
        hashcat \
        john \
        sqlmap \
        whatweb \
        dnsutils \
        net-tools \
        unzip \
        zip \
        tar \
        gzip
}

# Install Go-based tools
install_go_tools() {
    log "Installing Go-based security tools..."
    
    # ProjectDiscovery tools
    go install -v github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest
    go install -v github.com/projectdiscovery/httpx/cmd/httpx@latest
    go install -v github.com/projectdiscovery/naabu/v2/cmd/naabu@latest
    go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest
    go install -v github.com/projectdiscovery/katana/cmd/katana@latest
    go install -v github.com/projectdiscovery/notify/cmd/notify@latest
    
    # Other Go tools
    go install github.com/lc/gau/v2/cmd/gau@latest
    go install github.com/tomnomnom/waybackurls@latest
    go install github.com/tomnomnom/unfurl@latest
    go install github.com/ffuf/ffuf@latest
    go install github.com/OJ/gobuster/v3@latest
    go install -v github.com/owasp-amass/amass/v4/...@master
    
    log "Go tools installed successfully"
}

# Install Rust-based tools
install_rust_tools() {
    log "Installing Rust-based security tools..."
    source ~/.cargo/env
    cargo install rustscan
    log "Rust tools installed successfully"
}

# Install Python-based tools
install_python_tools() {
    log "Installing Python-based security tools..."
    
    # Create tools directory
    sudo mkdir -p /opt/tools
    
    # Sublist3r
    if [ ! -d "/opt/tools/Sublist3r" ]; then
        git clone https://github.com/aboul3la/Sublist3r.git /opt/tools/Sublist3r
        cd /opt/tools/Sublist3r
        pip3 install -r requirements.txt
        sudo chmod +x sublist3r.py
        sudo ln -sf /opt/tools/Sublist3r/sublist3r.py /usr/local/bin/sublist3r
    fi
    
    # GitGraber
    if [ ! -d "/opt/tools/gitGraber" ]; then
        git clone https://github.com/hisxo/gitGraber.git /opt/tools/gitGraber
        cd /opt/tools/gitGraber
        pip3 install -r requirements.txt
        sudo chmod +x gitGraber.py
        sudo ln -sf /opt/tools/gitGraber/gitGraber.py /usr/local/bin/gitgraber
    fi
    
    # The Harvester
    if [ ! -d "/opt/tools/theHarvester" ]; then
        git clone https://github.com/laramies/theHarvester.git /opt/tools/theHarvester
        cd /opt/tools/theHarvester
        pip3 install -r requirements/base.txt
        sudo chmod +x theHarvester.py
        sudo ln -sf /opt/tools/theHarvester/theHarvester.py /usr/local/bin/theharvester
    fi
    
    # SpiderFoot
    if [ ! -d "/opt/tools/spiderfoot" ]; then
        git clone https://github.com/smicallef/spiderfoot.git /opt/tools/spiderfoot
        cd /opt/tools/spiderfoot
        pip3 install -r requirements.txt
        sudo chmod +x sf.py
        sudo ln -sf /opt/tools/spiderfoot/sf.py /usr/local/bin/spiderfoot
    fi
    
    # CMSeek
    if [ ! -d "/opt/tools/CMSeek" ]; then
        git clone https://github.com/Tuhinshubhra/CMSeek.git /opt/tools/CMSeek
        cd /opt/tools/CMSeek
        pip3 install -r requirements.txt
        sudo chmod +x cmseek.py
        sudo ln -sf /opt/tools/CMSeek/cmseek.py /usr/local/bin/cmseek
    fi
    
    # XSStrike
    if [ ! -d "/opt/tools/XSStrike" ]; then
        git clone https://github.com/s0md3v/XSStrike.git /opt/tools/XSStrike
        cd /opt/tools/XSStrike
        pip3 install -r requirements.txt
        sudo chmod +x xsstrike.py
        sudo ln -sf /opt/tools/XSStrike/xsstrike.py /usr/local/bin/xsstrike
    fi
    
    # JWT Tool
    if [ ! -d "/opt/tools/jwt_tool" ]; then
        git clone https://github.com/ticarpi/jwt_tool.git /opt/tools/jwt_tool
        cd /opt/tools/jwt_tool
        pip3 install -r requirements.txt
        sudo chmod +x jwt_tool.py
        sudo ln -sf /opt/tools/jwt_tool/jwt_tool.py /usr/local/bin/jwt_tool
    fi
    
    # Install pip packages
    pip3 install ghauri shodan
    
    log "Python tools installed successfully"
}

# Install Ruby-based tools
install_ruby_tools() {
    log "Installing Ruby-based security tools..."
    sudo gem install wpscan
    log "Ruby tools installed successfully"
}

# Install additional tools
install_additional_tools() {
    log "Installing additional security tools..."
    
    # Feroxbuster
    if ! command -v feroxbuster &> /dev/null; then
        wget -q https://github.com/epi052/feroxbuster/releases/latest/download/feroxbuster_amd64.deb.zip -O /tmp/feroxbuster.zip
        unzip -q /tmp/feroxbuster.zip -d /tmp
        sudo dpkg -i /tmp/feroxbuster_*.deb
        rm -rf /tmp/feroxbuster*
    fi
    
    # GoPhish
    if ! command -v gophish &> /dev/null; then
        wget -q https://github.com/gophish/gophish/releases/download/v0.12.1/gophish-v0.12.1-linux-64bit.zip -O /tmp/gophish.zip
        unzip -q /tmp/gophish.zip -d /tmp
        sudo mv /tmp/gophish /usr/local/bin/
        sudo chmod +x /usr/local/bin/gophish
        rm /tmp/gophish.zip
    fi
    
    log "Additional tools installed successfully"
}

# Setup wordlists
setup_wordlists() {
    log "Setting up wordlists..."
    
    sudo mkdir -p /opt/wordlists
    
    # SecLists
    if [ ! -d "/opt/wordlists/SecLists" ]; then
        git clone https://github.com/danielmiessler/SecLists.git /opt/wordlists/SecLists
    fi
    
    # Additional wordlists
    wget -q https://github.com/Bo0oM/fuzz.txt/raw/master/fuzz.txt -O /opt/wordlists/fuzz.txt
    wget -q https://raw.githubusercontent.com/digination/dirbuster-ng/master/wordlists/common.txt -O /opt/wordlists/common.txt
    
    log "Wordlists setup completed"
}

# Update tool databases
update_databases() {
    log "Updating tool databases..."
    
    # Update Nuclei templates
    if command -v nuclei &> /dev/null; then
        nuclei -update-templates -silent
    fi
    
    # Update WPScan database
    if command -v wpscan &> /dev/null; then
        wpscan --update --no-banner
    fi
    
    log "Databases updated successfully"
}

# Verify installations
verify_tools() {
    log "Verifying tool installations..."
    
    tools=(
        "subfinder" "httpx" "naabu" "nuclei" "katana" "gau" "waybackurls"
        "ffuf" "gobuster" "amass" "rustscan" "feroxbuster" "sublist3r"
        "gitgraber" "theharvester" "spiderfoot" "cmseek" "xsstrike"
        "jwt_tool" "wpscan" "ghauri" "gophish" "nmap" "hydra" "hashcat"
        "sqlmap" "whatweb"
    )
    
    missing_tools=()
    
    for tool in "${tools[@]}"; do
        if command -v "$tool" &> /dev/null; then
            info "✓ $tool is installed"
        else
            error "✗ $tool is NOT installed"
            missing_tools+=("$tool")
        fi
    done
    
    if [ ${#missing_tools[@]} -eq 0 ]; then
        log "All tools installed successfully!"
    else
        error "Missing tools: ${missing_tools[*]}"
        exit 1
    fi
}

# Main installation function
main() {
    log "Starting Bug Bounty Tools Installation..."
    
    check_root
    update_system
    install_go
    install_python
    install_rust
    install_nodejs
    install_ruby
    install_system_tools
    install_go_tools
    install_rust_tools
    install_python_tools
    install_ruby_tools
    install_additional_tools
    setup_wordlists
    update_databases
    verify_tools
    
    log "Installation completed successfully!"
    log "Please restart your terminal or run 'source ~/.bashrc' to update your PATH"
}

# Run main function
main "$@"
