
FROM kalilinux/kali-rolling

# Update and install essential tools
RUN apt-get update && apt-get install -y \
    nmap \
    sqlmap \
    amass \
    subfinder \
    httpx-toolkit \
    naabu \
    nuclei \
    hydra \
    metasploit-framework \
    git \
    curl \
    wget \
    python3 \
    python3-pip \
    iputils-ping \
    dnsutils \
    && rm -rf /var/lib/apt/lists/*

# Install some Go tools if not in repo (Allocated standard kali tools usually suffice)

# Create a workspace
WORKDIR /app

# Entrypoint to keep container alive or run command
ENTRYPOINT ["/bin/bash", "-c"]
