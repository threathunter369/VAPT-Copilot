# Bug Bounty Platform Makefile

.PHONY: help build run stop clean logs shell test backup restore update

# Default target
help:
	@echo "Bug Bounty Platform - Available Commands:"
	@echo ""
	@echo "  build          Build the Docker containers"
	@echo "  run            Start the platform"
	@echo "  stop           Stop the platform"
	@echo "  restart        Restart the platform"
	@echo "  clean          Clean up containers and images"
	@echo "  logs           Show application logs"
	@echo "  shell          Access container shell"
	@echo "  test           Run tests"
	@echo "  backup         Backup data"
	@echo "  restore        Restore from backup"
	@echo "  update         Update tools and dependencies"
	@echo "  dev            Start in development mode"
	@echo "  prod           Start in production mode"
	@echo "  status         Show container status"
	@echo "  stats          Show container statistics"
	@echo ""

# Build containers
build:
	@echo "Building Bug Bounty Platform containers..."
	docker-compose build --no-cache

# Start the platform
run:
	@echo "Starting Bug Bounty Platform..."
	docker-compose up -d
	@echo "Platform started! Access at http://localhost:5000"

# Stop the platform
stop:
	@echo "Stopping Bug Bounty Platform..."
	docker-compose down

# Restart the platform
restart: stop run

# Clean up
clean:
	@echo "Cleaning up containers and images..."
	docker-compose down -v --rmi all
	docker system prune -f

# Show logs
logs:
	docker-compose logs -f bugbounty-platform

# Access container shell
shell:
	docker-compose exec bugbounty-platform /bin/bash

# Run tests
test:
	@echo "Running tests..."
	docker-compose exec bugbounty-platform python -m pytest tests/ -v

# Development mode
dev:
	@echo "Starting in development mode..."
	FLASK_ENV=development docker-compose -f docker-compose.yml -f docker-compose.dev.yml up

# Production mode
prod:
	@echo "Starting in production mode..."
	FLASK_ENV=production docker-compose up -d

# Show container status
status:
	docker-compose ps

# Show container statistics
stats:
	docker stats

# Backup data
backup:
	@echo "Creating backup..."
	mkdir -p backups
	docker-compose exec bugbounty-platform tar -czf /tmp/backup-$(shell date +%Y%m%d-%H%M%S).tar.gz /app/results /app/logs
	docker cp $$(docker-compose ps -q bugbounty-platform):/tmp/backup-$(shell date +%Y%m%d-%H%M%S).tar.gz ./backups/

# Restore from backup
restore:
	@echo "Available backups:"
	@ls -la backups/
	@read -p "Enter backup filename: " backup; \
	docker cp ./backups/$$backup $$(docker-compose ps -q bugbounty-platform):/tmp/restore.tar.gz; \
	docker-compose exec bugbounty-platform tar -xzf /tmp/restore.tar.gz -C /

# Update tools and dependencies
update:
	@echo "Updating tools and dependencies..."
	docker-compose exec bugbounty-platform bash -c "nuclei -update-templates && wpscan --update"
	docker-compose exec bugbounty-platform pip install --upgrade -r requirements.txt

# Install tools locally (without Docker)
install-local:
	@echo "Installing tools locally..."
	chmod +x scripts/install_tools.sh
	./scripts/install_tools.sh

# Generate SSL certificates for HTTPS
ssl:
	@echo "Generating SSL certificates..."
	mkdir -p ssl
	openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
		-keyout ssl/key.pem -out ssl/cert.pem \
		-subj "/C=US/ST=State/L=City/O=Organization/CN=localhost"

# Database operations
db-init:
	docker-compose exec bugbounty-platform python -c "from app import create_app, db; app = create_app(); app.app_context().push(); db.create_all()"

db-migrate:
	docker-compose exec bugbounty-platform flask db migrate

db-upgrade:
	docker-compose exec bugbounty-platform flask db upgrade

# Monitoring
monitor:
	@echo "Container resource usage:"
	docker stats --no-stream
	@echo ""
	@echo "Disk usage:"
	docker system df
	@echo ""
	@echo "Network usage:"
	docker network ls

# Security scan
security-scan:
	@echo "Running security scan on containers..."
	docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
		aquasec/trivy image bugbounty-platform_bugbounty-platform

# Performance test
perf-test:
	@echo "Running performance tests..."
	docker run --rm --network host \
		williamyeh/wrk -t12 -c400 -d30s http://localhost:5000/

# Check tool versions
versions:
	@echo "Checking tool versions..."
	docker-compose exec bugbounty-platform bash -c "\
		echo 'Subfinder: ' && subfinder -version 2>/dev/null || echo 'Not installed'; \
		echo 'Nmap: ' && nmap --version | head -1; \
		echo 'Nuclei: ' && nuclei -version 2>/dev/null || echo 'Not installed'; \
		echo 'Hydra: ' && hydra -h | head -1; \
		echo 'SQLMap: ' && sqlmap --version 2>/dev/null || echo 'Not installed'; \
	"

# Quick setup for new installations
setup: build run db-init
	@echo "Setup complete! Platform is ready to use."
	@echo "Access the platform at: http://localhost:5000"
	@echo "Default credentials will be displayed in the logs."

# Troubleshooting
troubleshoot:
	@echo "=== Troubleshooting Information ==="
	@echo "Docker version:"
	docker --version
	@echo ""
	@echo "Docker Compose version:"
	docker-compose --version
	@echo ""
	@echo "Container status:"
	docker-compose ps
	@echo ""
	@echo "Recent logs:"
	docker-compose logs --tail=50 bugbounty-platform
	@echo ""
	@echo "System resources:"
	docker system df
