# Bug Bounty Tools Backend

This directory contains the FastAPI backend for executing security tools in Docker containers.

## Prerequisites

1.  **Docker**: Ensure Docker Desktop is installed and running. The backend usage `docker run` commands.
2.  **Python 3.10+**: Ensure Python is installed.
3.  **Docker Image**: You must build the tools image properly.

## Setup

1.  **Build the Docker Image**:
    Run this command in the project root:
    ```bash
    docker build -t bugbounty-tools -f Dockerfile.tools .
    ```

2.  **Install Python Dependencies**:
    ```bash
    cd backend
    pip install -r requirements.txt
    ```

3.  **Run the Backend Server**:
    ```bash
    cd backend
    python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
    ```

## Usage

The frontend (Next.js) is configured to look for this backend at `http://127.0.0.1:8000`.
If the backend is running, the "Run Tool" buttons in the scanning page will execute the tools inside the Docker container.
If the backend is down or unreachable, the frontend will fall back to simulation mode.

## API Endpoints

-   `POST /api/scan/subfinder`: Runs Subfinder
-   `POST /api/scan/httpx`: Runs HTTPX
-   `POST /api/scan/katana`: Runs Katana
-   `POST /api/scan/nuclei`: Runs Nuclei
