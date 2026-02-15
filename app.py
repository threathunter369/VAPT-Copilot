from flask import Flask, render_template, request, jsonify, redirect, url_for, flash, session
from flask_cors import CORS
import subprocess
import threading
import json
import os
import time
from datetime import datetime
import uuid
import firebase_admin
from firebase_admin import credentials, auth as firebase_auth, firestore
from functools import wraps
import asyncio

# AI Analysis Engine
try:
    from AGI_Agents.sentinel_agents.ai_analysis_engine import AIAnalysisEngine
    ai_engine = AIAnalysisEngine()
except Exception as e:
    print(f"CRITICAL: Failed to initialize AI Analysis Engine: {e}")
    ai_engine = None

app = Flask(__name__)
CORS(app)
app.secret_key = os.environ.get('FLASK_SECRET_KEY', os.urandom(32).hex())

# Initialize Firebase Admin SDK
# You'll need to download your service account key from Firebase Console
# and place it in the project directory
try:
    cred = credentials.Certificate('firebase-service-account.json')
    firebase_admin.initialize_app(cred)
    db = firestore.client()
except Exception as e:
    print(f"Firebase initialization failed: {e}")
    db = None

# Global variables to store scan results and status
scan_results = {}
active_scans = {}

def verify_firebase_token(f):
    """Decorator to verify Firebase ID token"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        token = request.headers.get('Authorization')
        if token:
            try:
                # Remove 'Bearer ' prefix if present
                if token.startswith('Bearer '):
                    token = token[7:]
                
                decoded_token = firebase_auth.verify_id_token(token)
                request.user = decoded_token
                return f(*args, **kwargs)
            except Exception as e:
                return jsonify({'error': 'Invalid token'}), 401
        else:
            return jsonify({'error': 'No token provided'}), 401
    return decorated_function

class ScanManager:
    def __init__(self):
        self.results_dir = "results"
        if not os.path.exists(self.results_dir):
            os.makedirs(self.results_dir)
    
    def execute_command(self, command, scan_id, tool_name, user_id=None):
        """Execute a command and store results"""
        try:
            active_scans[scan_id] = {
                'status': 'running',
                'tool': tool_name,
                'start_time': datetime.now(),
                'command': command,
                'user_id': user_id
            }
            
            # ⚠️ SECURITY: Parse command into safe argument list
            # Avoid shell=True to prevent command injection
            if isinstance(command, str):
                # Split command safely - this is still risky, ideally pass as list from start
                import shlex
                command_list = shlex.split(command)
            else:
                command_list = command
            
            # Execute without shell to prevent injection
            result = subprocess.run(
                command_list, 
                capture_output=True, 
                text=True, 
                timeout=300,
                shell=False  # ✅ Never use shell=True with user input
            )
            
            scan_result = {
                'tool': tool_name,
                'command': command,
                'output': result.stdout,
                'error': result.stderr,
                'return_code': result.returncode,
                'timestamp': datetime.now(),
                'status': 'completed',
                'user_id': user_id
            }
            
            scan_results[scan_id] = scan_result
            
            # Store in Firebase if available
            if db and user_id:
                try:
                    db.collection('scan_results').document(scan_id).set({
                        'tool': tool_name,
                        'command': command,
                        'output': result.stdout,
                        'error': result.stderr,
                        'return_code': result.returncode,
                        'timestamp': firestore.SERVER_TIMESTAMP,
                        'status': 'completed',
                        'user_id': user_id
                    })
                except Exception as e:
                    print(f"Failed to store result in Firebase: {e}")
            
            if scan_id in active_scans:
                del active_scans[scan_id]
                
        except subprocess.TimeoutExpired:
            scan_result = {
                'tool': tool_name,
                'command': command,
                'output': '',
                'error': 'Command timed out after 5 minutes',
                'return_code': -1,
                'timestamp': datetime.now(),
                'status': 'timeout',
                'user_id': user_id
            }
            scan_results[scan_id] = scan_result
            if scan_id in active_scans:
                del active_scans[scan_id]
        except Exception as e:
            scan_result = {
                'tool': tool_name,
                'command': command,
                'output': '',
                'error': str(e),
                'return_code': -1,
                'timestamp': datetime.now(),
                'status': 'error',
                'user_id': user_id
            }
            scan_results[scan_id] = scan_result
            if scan_id in active_scans:
                del active_scans[scan_id]

scan_manager = ScanManager()

@app.route('/')
def landing():
    """Landing page route"""
    return render_template('landing.html')

@app.route('/home')
def home():
    """Alternative home route"""
    return render_template('landing.html')

@app.route('/auth')
def auth_page():
    """Authentication page route"""
    return render_template('auth.html')

@app.route('/dashboard')
def dashboard():
    """Dashboard route - requires authentication"""
    return render_template('dashboard.html', 
                         recent_scans=list(scan_results.values())[-10:],
                         active_scans=active_scans)

@app.route('/recon')
def recon():
    return render_template('recon.html')

@app.route('/scanning')
def scanning():
    return render_template('scanning.html')

@app.route('/exploitation')
def exploitation():
    return render_template('exploitation.html')

@app.route('/results')
def results():
    return render_template('results.html', results=scan_results)

# API Routes with Firebase authentication
@app.route('/api/scan/subfinder', methods=['POST'])
@verify_firebase_token
def run_subfinder():
    target = request.json.get('target')
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"subfinder -d {target} -silent"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'Subfinder', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/httpx', methods=['POST'])
@verify_firebase_token
def run_httpx():
    target = request.json.get('target')
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"echo {target} | httpx -silent -status-code -title -tech-detect"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'httpx', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/naabu', methods=['POST'])
@verify_firebase_token
def run_naabu():
    target = request.json.get('target')
    ports = request.json.get('ports', 'top-1000')
    
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    user_id = request.user.get('uid')
    
    if ports == 'top-1000':
        command = f"naabu -host {target} -top-ports 1000 -silent"
    else:
        command = f"naabu -host {target} -p {ports} -silent"
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'Naabu', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/nuclei', methods=['POST'])
@verify_firebase_token
def run_nuclei():
    target = request.json.get('target')
    severity = request.json.get('severity', 'medium,high,critical')
    
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"nuclei -u {target} -severity {severity} -silent"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'Nuclei', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/gau', methods=['POST'])
@verify_firebase_token
def run_gau():
    target = request.json.get('target')
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"gau {target}"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'GAU', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/gobuster', methods=['POST'])
@verify_firebase_token
def run_gobuster():
    target = request.json.get('target')
    wordlist = request.json.get('wordlist', '/usr/share/wordlists/dirb/common.txt')
    
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"gobuster dir -u {target} -w {wordlist} -q"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'Gobuster', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/ffuf', methods=['POST'])
@verify_firebase_token
def run_ffuf():
    target = request.json.get('target')
    wordlist = request.json.get('wordlist', '/usr/share/wordlists/dirb/common.txt')
    
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"ffuf -u {target}/FUZZ -w {wordlist} -mc 200,204,301,302,307,401,403 -s"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'Ffuf', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/sqlmap', methods=['POST'])
@verify_firebase_token
def run_sqlmap():
    target = request.json.get('target')
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"sqlmap -u '{target}' --batch --random-agent --level=1 --risk=1"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'SQLMap', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/xsstrike', methods=['POST'])
@verify_firebase_token
def run_xsstrike():
    target = request.json.get('target')
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"python3 /opt/XSStrike/xsstrike.py -u {target} --crawl"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'XSStrike', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/waybackurls', methods=['POST'])
@verify_firebase_token
def run_waybackurls():
    target = request.json.get('target')
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"waybackurls {target}"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'Waybackurls', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/katana', methods=['POST'])
@verify_firebase_token
def run_katana():
    target = request.json.get('target')
    depth = request.json.get('depth', '2')
    
    if not target:
        return jsonify({'error': 'Target is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"katana -u {target} -d {depth} -silent"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'Katana', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/jwt_tool', methods=['POST'])
@verify_firebase_token
def run_jwt_tool():
    jwt_token = request.json.get('jwt_token')
    if not jwt_token:
        return jsonify({'error': 'JWT token is required'}), 400
    
    scan_id = str(uuid.uuid4())
    command = f"python3 /opt/jwt_tool/jwt_tool.py {jwt_token}"
    user_id = request.user.get('uid')
    
    thread = threading.Thread(target=scan_manager.execute_command, 
                            args=(command, scan_id, 'JWT_Tool', user_id))
    thread.start()
    
    return jsonify({'scan_id': scan_id, 'status': 'started'})

@app.route('/api/scan/status/<scan_id>')
def get_scan_status(scan_id):
    if scan_id in active_scans:
        return jsonify(active_scans[scan_id])
    elif scan_id in scan_results:
        return jsonify(scan_results[scan_id])
    else:
        return jsonify({'error': 'Scan not found'}), 404

@app.route('/api/scan/result/<scan_id>')
def get_scan_result(scan_id):
    if scan_id in scan_results:
        return jsonify(scan_results[scan_id])
    else:
        return jsonify({'error': 'Result not found'}), 404

@app.route('/api/user/profile', methods=['GET'])
@verify_firebase_token
def get_user_profile():
    """Get user profile information"""
    user_id = request.user.get('uid')
    
    if db:
        try:
            user_doc = db.collection('users').document(user_id).get()
            if user_doc.exists:
                return jsonify(user_doc.to_dict())
            else:
                return jsonify({'error': 'User not found'}), 404
        except Exception as e:
            return jsonify({'error': str(e)}), 500
    else:
        return jsonify({'error': 'Database not available'}), 500

@app.route('/api/ai/analyze', methods=['POST'])
@verify_firebase_token
def analyze_output():
    if ai_engine is None:
        return jsonify({
            'error': 'AI Analysis Engine is not initialized. Check server logs for details.'
        }), 503

    data = request.json
    tool_output = data.get('output')
    
    if not tool_output:
        return jsonify({'error': 'No tool output provided'}), 400
        
    try:
        # Run the async analysis engine
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        try:
            analysis_result = loop.run_until_complete(ai_engine.analyze_outputs(tool_output))
            return jsonify(analysis_result)
        finally:
            loop.close()
    except Exception as e:
        print(f"AI Analysis failed: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
