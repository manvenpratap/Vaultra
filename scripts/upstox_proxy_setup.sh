#!/usr/bin/env bash
# ==============================================================================
# MultiTrader - Upstox Static IP Proxy Gateway Setup Script
# ==============================================================================
# Run this script on any lightweight cloud VPS (e.g. AWS EC2 in Mumbai ap-south-1,
# DigitalOcean, Hetzner, or Oracle Cloud Free Tier) to turn it into an authenticated
# static IP proxy for Upstox SEBI API compliance.
#
# Usage:
#   curl -sSL https://raw.githubusercontent.com/.../scripts/upstox_proxy_setup.sh | bash
#   OR: bash upstox_proxy_setup.sh [PORT] [USERNAME] [PASSWORD]
# ==============================================================================

set -e

PROXY_PORT=${1:-8888}
PROXY_USER=${2:-trader}
PROXY_PASS=${3:-$(openssl rand -hex 8 2>/dev/null || echo "VaultraPass99")}

echo "=========================================================="
echo " MultiTrader - Upstox Static IP Proxy Gateway Setup"
echo "=========================================================="

# 1. Detect public IP of this VPS
PUBLIC_IP=$(curl -s https://api.ipify.org || curl -s https://ifconfig.me || echo "YOUR_VPS_IP")
echo "[*] Detected Cloud Server Public Static IP: $PUBLIC_IP"

# 2. Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo "[!] Please run as root or with sudo to install tinyproxy/squid."
  echo "    Running userland Python proxy fallback on port $PROXY_PORT..."
  
  cat << 'PYEOF' > /tmp/userland_proxy.py
import sys, http.server, socketserver, urllib.request, base64

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8888
AUTH_TOKEN = base64.b64encode(f"{sys.argv[2]}:{sys.argv[3]}".encode()).decode() if len(sys.argv) > 3 else None

class ProxyHandler(http.server.BaseHTTPRequestHandler):
    def do_CONNECT(self):
        # Handle HTTPS tunneling
        import socket, select
        if AUTH_TOKEN:
            auth = self.headers.get("Proxy-Authorization", "")
            if auth != f"Basic {AUTH_TOKEN}":
                self.send_response(407)
                self.send_header("Proxy-Authenticate", 'Basic realm="MultiTrader Upstox Proxy"')
                self.end_headers()
                return
        host, port = self.path.split(":")
        port = int(port)
        try:
            target_sock = socket.create_connection((host, port), timeout=10)
            self.send_response(200, "Connection Established")
            self.end_headers()
        except Exception as e:
            self.send_error(502, f"Bad Gateway: {e}")
            return

        conns = [self.connection, target_sock]
        while True:
            r, _, x = select.select(conns, [], conns, 30)
            if x or not r: break
            for sock in r:
                other = target_sock if sock is self.connection else self.connection
                data = sock.recv(8192)
                if not data: return
                other.sendall(data)

print(f"[*] MultiTrader Proxy listening on 0.0.0.0:{PORT}")
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("", PORT), ProxyHandler) as httpd:
    httpd.serve_forever()
PYEOF
  echo "[*] Starting Python proxy in background..."
  nohup python3 /tmp/userland_proxy.py "$PROXY_PORT" "$PROXY_USER" "$PROXY_PASS" > /tmp/proxy.log 2>&1 &
else
  # Install tinyproxy
  echo "[*] Installing tinyproxy..."
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq && apt-get install -y -qq tinyproxy apache2-utils >/dev/null
  elif command -v yum >/dev/null 2>&1; then
    yum install -y epel-release && yum install -y tinyproxy httpd-tools >/dev/null
  fi

  # Configure tinyproxy
  TINY_CONF="/etc/tinyproxy/tinyproxy.conf"
  if [ -f "$TINY_CONF" ]; then
    sed -i "s/^Port .*/Port $PROXY_PORT/" "$TINY_CONF"
    sed -i "s/^Listen .*/Listen 0.0.0.0/" "$TINY_CONF"
    sed -i 's/^Allow /#Allow /' "$TINY_CONF" # Allow all incoming with auth
    echo "BasicAuth $PROXY_USER $PROXY_PASS" >> "$TINY_CONF"
    systemctl restart tinyproxy
    systemctl enable tinyproxy
  fi
fi

echo ""
echo "=========================================================="
echo " Upstox Static IP Proxy Gateway is READY!"
echo "=========================================================="
echo " 1. Static Egress IP: $PUBLIC_IP"
echo " 2. Proxy Port:       $PROXY_PORT"
echo " 3. Username:         $PROXY_USER"
echo " 4. Password:         $PROXY_PASS"
echo ""
echo " In MultiTrader, enter your Static Proxy URL:"
echo "   http://$PROXY_USER:$PROXY_PASS@$PUBLIC_IP:$PROXY_PORT"
echo ""
echo " In Upstox Developer Console (https://upstox.com/developer):"
echo "   Go to: My Apps -> Your App -> Static IPs"
echo "   Register Primary IP: $PUBLIC_IP"
echo "=========================================================="

