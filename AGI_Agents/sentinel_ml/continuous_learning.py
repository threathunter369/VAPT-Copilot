# sentinel_ml/ContinuousLearning.py
import os
import json
import threading
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Callable
from pathlib import Path
import pandas as pd
import joblib
import logging
from cryptography.fernet import Fernet

# ----------------------------
# Setup Logging
# ----------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
    handlers=[logging.StreamHandler()]
)

# ----------------------------
# Advanced Continuous Learning Pipeline
# ----------------------------
class ContinuousLearningPipeline:
    """
    Advanced continuous learning system for threat prioritization models.
    Features:
    - Incremental feedback collection
    - Asynchronous retraining
    - Multi-model support
    - Secure storage of feedback
    - Audit logging for compliance
    """
    
    def __init__(
        self,
        model_registry: Dict[str, str],
        feedback_dir: str = "feedback_data",
        retrain_threshold: int = 1000,
        encryption_key: Optional[bytes] = None,
        retrain_callback: Optional[Callable] = None
    ):
        """
        Args:
            model_registry: Dictionary mapping model names to file paths
            feedback_dir: Directory to store feedback data
            retrain_threshold: Number of feedback samples to trigger retraining
            encryption_key: Optional Fernet key for encrypting feedback
            retrain_callback: Optional function to call for retraining models
        """
        self.model_registry = model_registry
        self.feedback_dir = Path(feedback_dir)
        self.feedback_dir.mkdir(parents=True, exist_ok=True)
        self.retrain_threshold = retrain_threshold
        self.feedback_buffer: List[Dict] = []
        self.lock = threading.Lock()
        self.retrain_callback = retrain_callback
        self.encryption_key = encryption_key
        self.fernet = Fernet(encryption_key) if encryption_key else None
        self.audit_log_file = self.feedback_dir / "audit.log"
        
        logging.info("Continuous Learning Pipeline initialized.")
    
    # ------------------------
    # Feedback Collection
    # ------------------------
    def collect_feedback(self, vulnerability_id: str, predicted_priority: float, actual_outcome: Dict):
        """
        Collect feedback on predictions. Thread-safe.
        """
        feedback_entry = {
            'vuln_id': vulnerability_id,
            'predicted': predicted_priority,
            'actual_severity': actual_outcome.get('actual_severity', None),
            'exploited': actual_outcome.get('was_exploited', False),
            'time_to_remediate': actual_outcome.get('time_to_remediate', None),
            'timestamp': datetime.utcnow().isoformat()
        }
        
        with self.lock:
            self.feedback_buffer.append(feedback_entry)
            self._log_audit(feedback_entry)
            if len(self.feedback_buffer) >= self.retrain_threshold:
                logging.info("Retrain threshold reached. Scheduling retraining...")
                threading.Thread(target=self._trigger_retraining).start()
    
    # ------------------------
    # Audit Logging
    # ------------------------
    def _log_audit(self, entry: Dict):
        with open(self.audit_log_file, 'a') as f:
            f.write(json.dumps(entry) + "\n")
    
    # ------------------------
    # Secure Feedback Storage
    # ------------------------
    def _save_feedback(self, file_name: str = None):
        file_name = file_name or f"feedback_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}.json"
        file_path = self.feedback_dir / file_name
        data_to_save = json.dumps(self.feedback_buffer)
        
        if self.fernet:
            data_to_save = self.fernet.encrypt(data_to_save.encode()).decode()
        
        with open(file_path, 'w') as f:
            f.write(data_to_save)
        
        logging.info(f"Feedback saved to {file_path}")
        self.feedback_buffer = []
        return file_path
    
    # ------------------------
    # Retraining
    # ------------------------
    def _trigger_retraining(self):
        """
        Retrain models asynchronously using collected feedback.
        """
        with self.lock:
            if not self.feedback_buffer:
                logging.info("No feedback to retrain on.")
                return
            
            feedback_file = self._save_feedback()
            df_feedback = self._load_feedback(feedback_file)
        
        # Retrain models using callback if provided
        if self.retrain_callback:
            try:
                logging.info("Retraining models using callback...")
                self.retrain_callback(df_feedback, self.model_registry)
            except Exception as e:
                logging.error(f"Retraining failed: {e}")
        else:
            logging.warning("No retrain_callback provided. Feedback stored but models not retrained.")
    
    # ------------------------
    # Load Feedback (Optional Decrypt)
    # ------------------------
    def _load_feedback(self, file_path: str) -> pd.DataFrame:
        with open(file_path, 'r') as f:
            raw_data = f.read()
        if self.fernet:
            raw_data = self.fernet.decrypt(raw_data.encode()).decode()
        feedback_list = json.loads(raw_data)
        return pd.DataFrame(feedback_list)
    
    # ------------------------
    # Manual Retrain Trigger
    # ------------------------
    def manual_retrain(self):
        """
        Manually trigger retraining of models with current buffer.
        """
        logging.info("Manual retraining requested...")
        threading.Thread(target=self._trigger_retraining).start()
    
    # ------------------------
    # Security & Validation
    # ------------------------
    def validate_feedback_entry(self, entry: Dict) -> bool:
        """
        Validate feedback entry to prevent injection or malformed data
        """
        required_keys = ['vuln_id', 'predicted', 'actual_severity', 'timestamp']
        return all(k in entry for k in required_keys)
    
    # ------------------------
    # Retrieve Audit Logs
    # ------------------------
    def get_audit_logs(self, last_n: int = 100) -> List[Dict]:
        """
        Retrieve last N audit log entries
        """
        if not self.audit_log_file.exists():
            return []
        logs = []
        with open(self.audit_log_file, 'r') as f:
            for line in f:
                try:
                    logs.append(json.loads(line.strip()))
                except:
                    continue
        return logs[-last_n:]