# sentinel_ml/prioritization_engine_v2.py
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from torch_geometric.nn import GATConv
from torch_geometric.data import Data
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import StandardScaler
import networkx as nx
from datetime import datetime
from typing import List, Dict, Optional
from dataclasses import dataclass, field
import joblib
from transformers import AutoTokenizer, AutoModelForSequenceClassification, pipeline
import warnings

warnings.filterwarnings('ignore')

# ----------------------------
# Data Classes
# ----------------------------
@dataclass
class Vulnerability:
    id: str
    cvss_score: float = 5.0
    attack_vector: str = 'NETWORK'
    attack_complexity: str = 'LOW'
    privileges_required: str = 'NONE'
    user_interaction: str = 'NONE'
    scope: str = 'UNCHANGED'
    confidentiality_impact: str = 'MEDIUM'
    integrity_impact: str = 'MEDIUM'
    availability_impact: str = 'MEDIUM'
    epss_score: float = 0.0
    cwe_id: Optional[str] = None
    is_0day: bool = False
    has_poc: bool = False
    exploit_in_wild: bool = False
    description: str = ''
    published: str = field(default_factory=lambda: datetime.now().isoformat())
    trending_score: float = 0.0
    patch_available_days: int = 0
    exploit_released_days: int = 999
    apt_groups_targeting: List[str] = field(default_factory=list)
    ransomware_associated: bool = False
    dark_web_mentions: int = 0
    exploitdb_id: Optional[str] = None
    popularity_score: float = 0.0


@dataclass
class Context:
    asset_id: str = 'unknown'
    asset_name: str = 'Unknown'
    asset_criticality: int = 5
    exposure_level: int = 5
    data_sensitivity: int = 5
    affected_asset_count: int = 1
    business_impact: int = 5
    compliance_required: bool = False
    mitigating_controls: List[str] = field(default_factory=list)
    mttr: int = 30
    connected_assets: List[Dict] = field(default_factory=list)
    annual_revenue_at_risk: float = 0.0
    affected_users: int = 0
    reputational_risk: int = 5
    compliance_violation: bool = False


# ----------------------------
# Main Prioritization Engine
# ----------------------------
class ThreatPrioritizationML:
    """Multi-modal ML system for intelligent vulnerability prioritization"""
    
    DEFAULT_WEIGHTS = {
        'static': 0.20,
        'temporal': 0.15,
        'environmental': 0.25,
        'threat_intel': 0.15,
        'graph': 0.15,
        'nlp': 0.10
    }

    def __init__(self, model_paths: Dict = None):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        self.scaler = StandardScaler()
        self.model_paths = model_paths or {}
        self._load_models()

    # ------------------------
    # Model Loading
    # ------------------------
    def _load_models(self):
        try:
            self.gnn_model = ThreatGraphGNN().to(self.device)
            gnn_path = self.model_paths.get('gnn', 'models/gnn_threat_model.pt')
            self.gnn_model.load_state_dict(torch.load(gnn_path))
            
            rf_path = self.model_paths.get('risk_ensemble', 'models/risk_ensemble.pkl')
            self.risk_predictor = joblib.load(rf_path)
            
            exploit_path = self.model_paths.get('exploit_predictor', 'models/exploit_predictor.pkl')
            self.exploit_predictor = joblib.load(exploit_path)
            
            # NLP
            nlp_model_path = self.model_paths.get('security_bert', 'models/security-bert')
            self.nlp_pipeline = pipeline("text-classification", model=nlp_model_path, tokenizer=nlp_model_path)
        except Exception as e:
            print(f"[WARN] Models not found or failed to load: {e}. Initializing new models...")
            self._initialize_new_models()

    def _initialize_new_models(self):
        self.gnn_model = ThreatGraphGNN().to(self.device)
        self.risk_predictor = RandomForestRegressor(n_estimators=200, max_depth=20)
        self.exploit_predictor = RandomForestRegressor(n_estimators=150)
        self.nlp_pipeline = None

    # ------------------------
    # Main Scoring Function
    # ------------------------
    def calculate_priority_score(self, vuln: Vulnerability, context: Context, weights: Dict = None) -> Dict:
        w = weights or self.DEFAULT_WEIGHTS
        
        static_score = self._calculate_static_risk(vuln)
        temporal_score = self._calculate_temporal_risk(vuln)
        env_score = self._calculate_environmental_risk(context)
        ti_score = self._calculate_threat_intelligence_score(vuln)
        graph_score = self._calculate_graph_risk(vuln, context)
        nlp_score = self._analyze_description_nlp(vuln.description)
        
        final_score = (
            w['static'] * static_score +
            w['temporal'] * temporal_score +
            w['environmental'] * env_score +
            w['threat_intel'] * ti_score +
            w['graph'] * graph_score +
            w['nlp'] * nlp_score
        )
        
        confidence = self._calculate_confidence(vuln, context)
        explanation = self._generate_explanation(final_score, w, static_score, temporal_score, env_score, ti_score, graph_score, nlp_score, vuln, context)
        
        return {
            'priority_score': round(final_score, 2),
            'confidence': round(confidence, 2),
            'risk_level': self._score_to_level(final_score),
            'components': {
                'static_risk': round(static_score, 2),
                'temporal_risk': round(temporal_score, 2),
                'environmental_risk': round(env_score, 2),
                'threat_intelligence': round(ti_score, 2),
                'network_graph_risk': round(graph_score, 2),
                'semantic_risk': round(nlp_score, 2)
            },
            'explanation': explanation
        }

    # ------------------------
    # Individual Scorers
    # ------------------------
    def _calculate_static_risk(self, vuln: Vulnerability) -> float:
        features = np.array([
            vuln.cvss_score,
            1 if vuln.attack_vector=='NETWORK' else 0,
            1 if vuln.attack_complexity=='LOW' else 0,
            1 if vuln.privileges_required=='NONE' else 0,
            1 if vuln.user_interaction=='NONE' else 0,
            1 if vuln.scope=='CHANGED' else 0,
            1 if vuln.confidentiality_impact=='HIGH' else 0,
            1 if vuln.integrity_impact=='HIGH' else 0,
            1 if vuln.availability_impact=='HIGH' else 0,
            vuln.epss_score,
            self._get_cwe_risk_score(vuln.cwe_id),
            int(vuln.is_0day),
            int(vuln.has_poc),
            int(vuln.exploit_in_wild)
        ]).reshape(1, -1)
        
        if self.risk_predictor:
            return float(np.clip(self.risk_predictor.predict(features)[0], 0, 10))
        
        return float(np.clip(np.mean(features)*0.7, 0, 10))

    def _calculate_temporal_risk(self, vuln: Vulnerability) -> float:
        age_days = (datetime.now() - datetime.fromisoformat(vuln.published)).days
        score = 5.0 + (2.0 if age_days < 30 else 0) + (3.0 if vuln.exploit_released_days < 7 else 0)
        score += 1.5 if vuln.trending_score > 0.8 else 0
        return float(min(score, 10))

    def _calculate_environmental_risk(self, context: Context) -> float:
        score = context.asset_criticality*0.4 + context.exposure_level*0.3 + context.data_sensitivity*0.3
        return float(min(score, 10))

    def _calculate_threat_intelligence_score(self, vuln: Vulnerability) -> float:
        score = 5.0
        score += min(len(vuln.apt_groups_targeting)*0.5, 3.0)
        score += 2.0 if vuln.ransomware_associated else 0
        score += 1.5 if vuln.dark_web_mentions > 100 else 0
        score += 1.0 if vuln.exploitdb_id else 0
        return float(min(score, 10))

    def _calculate_graph_risk(self, vuln: Vulnerability, context: Context) -> float:
        G = nx.DiGraph()
        G.add_node(context.asset_id, type='affected', criticality=context.asset_criticality)
        for conn in context.connected_assets:
            G.add_node(conn['id'], type='connected', criticality=conn.get('criticality',5))
            G.add_edge(context.asset_id, conn['id'], weight=conn.get('connection_strength',1))
        
        blast_radius = nx.eigenvector_centrality(G, max_iter=500).get(context.asset_id, 0.5) * 10
        if self.gnn_model:
            data = self._graph_to_pyg(G)
            with torch.no_grad():
                gnn_score = self.gnn_model(data).item()
                return float((gnn_score + blast_radius)/2)
        return float(blast_radius)

    def _graph_to_pyg(self, G: nx.DiGraph) -> Data:
        x = [[node[1].get('criticality',5)/10, int(node[1].get('type')=='affected'), G.degree(node[0])/max(G.number_of_nodes(),1)] for node in G.nodes(data=True)]
        edge_index = [[list(G.nodes()).index(e[0]) for e in G.edges()], [list(G.nodes()).index(e[1]) for e in G.edges()]]
        return Data(x=torch.tensor(x,dtype=torch.float), edge_index=torch.tensor(edge_index,dtype=torch.long))

    def _analyze_description_nlp(self, description: str) -> float:
        if not self.nlp_pipeline or not description:
            return 5.0
        pred = self.nlp_pipeline(description[:512])[0]
        score = pred['score']*10 if pred['label'].lower()=='high' else 5.0
        return float(min(score, 10))

    # ------------------------
    # Helpers
    # ------------------------
    def _get_cwe_risk_score(self, cwe_id: Optional[str]) -> float:
        high = ['CWE-78','CWE-89','CWE-94','CWE-434']
        med = ['CWE-79','CWE-352','CWE-22']
        if cwe_id in high: return 1.0
        if cwe_id in med: return 0.6
        return 0.3

    def _calculate_confidence(self, vuln: Vulnerability, context: Context) -> float:
        confidence = 0.8
        if not vuln.cvss_score: confidence -= 0.2
        if not context.asset_criticality: confidence -= 0.1
        if not vuln.description: confidence -= 0.1
        return float(max(confidence, 0.3))

    def _generate_explanation(self, score, w, s, t, e, ti, g, nlp, vuln, context):
        factors = []
        if s>7: factors.append(f"Critical CVSS ({vuln.cvss_score})")
        if t>7: factors.append("Active exploitation detected")
        if e>7: factors.append(f"High-value asset ({context.asset_name})")
        if ti>7: factors.append(f"Targeted by {len(vuln.apt_groups_targeting)} APT groups")
        if g>7: factors.append("Critical network position")
        if nlp>7: factors.append("High exploitability keywords detected")
        return f"Priority Score: {score}/10\nPrimary Drivers:\n" + "\n".join(["• "+f for f in factors[:3]])

    def _score_to_level(self, score: float) -> str:
        return "CRITICAL" if score>=9 else "HIGH" if score>=7 else "MEDIUM" if score>=5 else "LOW" if score>=3 else "INFO"

# ----------------------------
# GNN
# ----------------------------
class ThreatGraphGNN(nn.Module):
    def __init__(self, num_features=3, hidden_dim=64, num_classes=1):
        super().__init__()
        self.conv1 = GATConv(num_features, hidden_dim, heads=4, concat=False)
        self.conv2 = GATConv(hidden_dim, hidden_dim, heads=4, concat=False)
        self.conv3 = GATConv(hidden_dim, hidden_dim, heads=2, concat=False)
        self.bn1 = nn.BatchNorm1d(hidden_dim)
        self.bn2 = nn.BatchNorm1d(hidden_dim)
        self.fc1 = nn.Linear(hidden_dim, 32)
        self.fc2 = nn.Linear(32, num_classes)
        self.dropout = nn.Dropout(0.3)

    def forward(self, data):
        x, edge_index = data.x, data.edge_index
        x = self.dropout(torch.relu(self.bn1(self.conv1(x, edge_index))))
        x = torch.relu(self.bn2(self.conv2(x, edge_index)))
        x = self.conv3(x, edge_index)
        x = torch.mean(x, dim=0)
        x = torch.relu(self.fc1(x))
        x = self.fc2(x)
        return torch.sigmoid(x) * 10