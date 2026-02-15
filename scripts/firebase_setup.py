#!/usr/bin/env python3
"""
Firebase setup script for BugBounty Pro platform
This script helps set up Firebase authentication and Firestore
"""

import json
import os

def create_firebase_rules():
    """Create Firestore security rules"""
    rules = """
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users can only access their own data
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Scan results can only be accessed by the user who created them
    match /scan_results/{scanId} {
      allow read, write: if request.auth != null && 
        request.auth.uid == resource.data.user_id;
      allow create: if request.auth != null && 
        request.auth.uid == request.resource.data.user_id;
    }
    
    // Public read access for platform statistics (optional)
    match /stats/{document} {
      allow read: if true;
      allow write: if false;
    }
  }
}
"""
    
    with open('firestore.rules', 'w') as f:
        f.write(rules)
    
    print("✓ Firestore security rules created")

def create_firebase_config():
    """Create Firebase configuration template"""
    config_template = {
        "type": "service_account",
        "project_id": "bughunter-bb8ab",
        "private_key_id": "YOUR_PRIVATE_KEY_ID",
        "private_key": "-----BEGIN PRIVATE KEY-----\\nYOUR_PRIVATE_KEY_HERE\\n-----END PRIVATE KEY-----\\n",
        "client_email": "firebase-adminsdk-xxxxx@bughunter-bb8ab.iam.gserviceaccount.com",
        "client_id": "YOUR_CLIENT_ID",
        "auth_uri": "https://accounts.google.com/o/oauth2/auth",
        "token_uri": "https://oauth2.googleapis.com/token",
        "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
        "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-xxxxx%40bughunter-bb8ab.iam.gserviceaccount.com"
    }
    
    if not os.path.exists('firebase-service-account.json'):
        with open('firebase-service-account-template.json', 'w') as f:
            json.dump(config_template, f, indent=2)
        
        print("✓ Firebase service account template created")
        print("⚠️  Please download your actual service account key from Firebase Console")
        print("   and replace firebase-service-account-template.json")
    else:
        print("✓ Firebase service account key already exists")

def main():
    """Main setup function"""
    print("Firebase Setup for BugBounty Pro")
    print("=" * 35)
    
    create_firebase_rules()
    create_firebase_config()
    
    print("\n" + "=" * 35)
    print("Firebase setup completed!")
    print("\nNext steps:")
    print("1. Go to Firebase Console (https://console.firebase.google.com/)")
    print("2. Select your project: bughunter-bb8ab")
    print("3. Go to Project Settings > Service Accounts")
    print("4. Click 'Generate new private key'")
    print("5. Download the JSON file and replace firebase-service-account-template.json")
    print("6. Rename it to firebase-service-account.json")
    print("7. Deploy Firestore rules using Firebase CLI")
    print("8. Enable Authentication in Firebase Console")

if __name__ == "__main__":
    main()
