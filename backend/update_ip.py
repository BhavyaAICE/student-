import socket
import re
import os
import json
import time

# #region agent log
def _dbg_log(loc, msg, data=None, h=None):
    try:
        log_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".cursor", "debug.log")
        os.makedirs(os.path.dirname(log_path), exist_ok=True)
        payload = {"location": loc, "message": msg, "timestamp": int(time.time() * 1000), "sessionId": "debug-session"}
        if data:
            payload["data"] = data
        if h:
            payload["hypothesisId"] = h
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(payload, default=str) + "\n")
    except Exception:
        pass
# #endregion


def get_local_ip():
    # #region agent log
    _dbg_log("update_ip.py:get_local_ip", "get_local_ip entry", {}, "H6")
    # #endregion
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        local_ip = s.getsockname()[0]
        s.close()
        # #region agent log
        _dbg_log("update_ip.py:get_local_ip", "IP detected", {"ip": local_ip}, "H6")
        # #endregion
        return local_ip
    except Exception as e:
        # #region agent log
        _dbg_log("update_ip.py:get_local_ip", "IP detection FAILED", {"error": str(e)}, "H6")
        # #endregion
        return "127.0.0.1"

def update_api_config(ip_address):
    # Path to api.js relative to this script
    # Assuming script is in backend/ folder, so we go up one level then into mobile/
    api_file_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'mobile', 'src', 'services', 'api.js')
    
    if not os.path.exists(api_file_path):
        print(f"Error: Could not find {api_file_path}")
        return

    try:
        with open(api_file_path, 'r', encoding='utf-8') as f:
            content = f.read()

        # Regex to find the API_BASE_URL line
        # const API_BASE_URL = 'http://192.168.x.x:8000/api';
        pattern = r"const API_BASE_URL = 'http://[0-9\.]+:8000/api';"
        replacement = f"const API_BASE_URL = 'http://{ip_address}:8000/api';"
        
        new_content = re.sub(pattern, replacement, content)
        
        if new_content != content:
            with open(api_file_path, 'w', encoding='utf-8') as f:
                f.write(new_content)
            # #region agent log
            _dbg_log("update_ip.py:update_api_config", "api.js updated", {"ip": ip_address, "path": api_file_path}, "H6")
            # #endregion
            print(f"Updated API_BASE_URL to {ip_address}")
        else:
            # #region agent log
            _dbg_log("update_ip.py:update_api_config", "api.js unchanged (already set)", {"ip": ip_address}, "H6")
            # #endregion
            print(f"API_BASE_URL is already set to {ip_address}")
            
    except Exception as e:
        print(f"Error updating API config: {e}")

def check_postgres():
    """Check if PostgreSQL is reachable on localhost:5432"""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(2)
        result = s.connect_ex(('localhost', 5432))
        s.close()
        
        if result == 0:
            # #region agent log
            _dbg_log("update_ip.py:check_postgres", "PostgreSQL reachable", {"port": 5432}, "H1")
            # #endregion
            print("PostgreSQL Database is RUNNING (Port 5432)")
            return True
        else:
            # #region agent log
            _dbg_log("update_ip.py:check_postgres", "PostgreSQL NOT reachable", {"port": 5432, "result": result}, "H1")
            # #endregion
            print("\n[ERROR] PostgreSQL Database is NOT RUNNING!")
            print("   Please start the PostgreSQL service manually.")
            print("   (Search 'Services' in Windows -> Start 'postgresql-x64-15')\n")
            return False
    except Exception:
        print("Could not verify PostgreSQL status.")
        return False

if __name__ == "__main__":
    print("\n--- SYSTEM CHECKS ---")
    
    # 1. Check DB
    db_running = check_postgres()
    
    # 2. Get IP
    ip = get_local_ip()
    print(f"Detected Local IP: {ip}")
    
    # 3. Update Mobile Config
    update_api_config(ip)
    
    print("---------------------\n")
