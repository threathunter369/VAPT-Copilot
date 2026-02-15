# Deploy to Google Cloud Run (Windows/PowerShell)

$PROJECT_ID = "vapt-copilot-7a67c"
$REGION = "us-central1"
$REPO_NAME = "bugbounty-repo"

# 1. Enable Services
Write-Host "Enabling Google Cloud APIs..."
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com

# 2. Create Artifact Registry
Write-Host "Checking Artifact Registry..."
gcloud artifacts repositories create $REPO_NAME --repository-format=docker --location=$REGION --description="Docker repository for Bug Bounty App"
# Ignore error if it already exists

# 3. Configure Docker
Write-Host "Configuring Docker..."
gcloud auth configure-docker "$REGION-docker.pkg.dev"

# 4. Build and Push Images
Write-Host "Building and pushing Docker images..."

$services = @(
    @{Name="recon"; Dockerfile="Dockerfile.recon"},
    @{Name="scanning"; Dockerfile="Dockerfile.scanning"},
    @{Name="exploitation"; Dockerfile="Dockerfile.exploitation"},
    @{Name="gateway"; Dockerfile="gateway/Dockerfile"},
    @{Name="frontend"; Dockerfile="Dockerfile.frontend"}
)

foreach ($svc in $services) {
    $imageName = "$REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/$($svc.Name)"
    Write-Host "Building $($svc.Name)..."
    docker build -t $imageName -f $svc.Dockerfile .
    docker push $imageName
}

# 5. Deploy Backend Services (NO public access - authenticated only)
Write-Host "`nDeploying backend services (authenticated only)..."

$backendServices = @(
    @{Name="recon"; Port="4001"; Memory="1Gi"},
    @{Name="scanning"; Port="4002"; Memory="1Gi"},
    @{Name="exploitation"; Port="4003"; Memory="1Gi"},
    @{Name="gateway"; Port="4000"; Memory="512Mi"}
)

foreach ($svc in $backendServices) {
    $imageName = "$REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/$($svc.Name)"
    Write-Host "Deploying $($svc.Name)..."
    gcloud run deploy $svc.Name `
        --image $imageName `
        --region $REGION `
        --platform managed `
        --port $svc.Port `
        --memory $svc.Memory `
        --cpu 1 `
        --timeout 300 `
        --no-allow-unauthenticated `
        --set-env-vars "PORT=$($svc.Port)"
}

# 6. Deploy Frontend (public access)
Write-Host "`nDeploying frontend (public)..."
$frontendImage = "$REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/frontend"
gcloud run deploy frontend `
    --image $frontendImage `
    --region $REGION `
    --platform managed `
    --port 3000 `
    --memory 512Mi `
    --cpu 1 `
    --timeout 60 `
    --allow-unauthenticated `
    --set-env-vars "NODE_ENV=production"

Write-Host "`n=== Deployment complete! ==="
Write-Host "Frontend URL:"
gcloud run services describe frontend --region $REGION --format 'value(status.url)'
