#!/bin/bash
# ============================================================
# MultiTrader — One-Command Launch Script
# Starts both backend (FastAPI) and frontend (Vite) dev servers
# ============================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${BLUE}"
echo "  ╔══════════════════════════════════════════════╗"
echo "  ║       MultiTrader Command Center             ║"
echo "  ║   Multi-Broker Family Trading Workstation    ║"
echo "  ╚══════════════════════════════════════════════╝"
echo -e "${NC}"

# Check .env exists
if [ ! -f .env ]; then
    echo -e "${YELLOW}⚠ No .env file found. Copying from .env.example...${NC}"
    cp .env.example .env
    echo -e "${YELLOW}  Please edit .env with your broker credentials before trading.${NC}"
fi

# Install backend dependencies if needed
if [ ! -d "backend/venv" ]; then
    echo -e "${GREEN}📦 Setting up Python virtual environment...${NC}"
    python3 -m venv backend/venv
    source backend/venv/bin/activate
    pip install -r backend/requirements.txt
else
    source backend/venv/bin/activate
fi

# Install frontend dependencies if needed
if [ ! -d "frontend/node_modules" ]; then
    echo -e "${GREEN}📦 Installing frontend dependencies...${NC}"
    cd frontend && npm install && cd ..
fi

# Start backend
echo -e "${GREEN}🚀 Starting Backend (FastAPI) on http://localhost:8000${NC}"
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!
cd ..

# Start frontend
echo -e "${GREEN}🚀 Starting Frontend (Vite) on http://localhost:5173${NC}"
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}  ✅ Backend:   http://localhost:8000${NC}"
echo -e "${GREEN}  ✅ Frontend:  http://localhost:5173${NC}"
echo -e "${GREEN}  ✅ API Docs:  http://localhost:8000/docs${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop both servers.${NC}"

# Cleanup on exit
cleanup() {
    echo ""
    echo -e "${YELLOW}Shutting down servers...${NC}"
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    echo -e "${GREEN}✅ All servers stopped.${NC}"
}

trap cleanup EXIT INT TERM

# Wait for both processes
wait
