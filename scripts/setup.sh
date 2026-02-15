#!/bin/bash

# Bug Bounty Platform Setup Script
echo "Setting up Bug Bounty Platform..."

# Create necessary directories
mkdir -p results
mkdir -p logs

# Install Python dependencies
echo "Installing Python dependencies..."
pip3 install -r requirements.txt

# Set up environment variables
if [ ! -f .env ]; then
    echo "Creating .env file..."
    cat > .env << EOF
FLASK_APP=app.py
FLASK_ENV=development
SECRET_KEY=your-secret-key-change-this
EOF
fi

# Make scripts executable
chmod +x scripts/*.py
chmod +x scripts/*.sh

echo "Setup completed!"
echo "To start the application, run: python3 app.py"
echo "To install tools, run: sudo python3 scripts/install_tools.py"
