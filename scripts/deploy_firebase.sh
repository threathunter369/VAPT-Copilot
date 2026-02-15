#!/bin/bash

# Firebase deployment script for BugBounty Pro
echo "Deploying Firebase configuration..."

# Check if Firebase CLI is installed
if ! command -v firebase &> /dev/null; then
    echo "Firebase CLI not found. Installing..."
    npm install -g firebase-tools
fi

# Login to Firebase (if not already logged in)
echo "Logging into Firebase..."
firebase login

# Initialize Firebase project
echo "Initializing Firebase project..."
firebase init firestore --project bughunter-bb8ab

# Deploy Firestore rules
echo "Deploying Firestore security rules..."
firebase deploy --only firestore:rules --project bughunter-bb8ab

# Enable Authentication
echo "Please enable Authentication in Firebase Console:"
echo "1. Go to https://console.firebase.google.com/project/bughunter-bb8ab/authentication"
echo "2. Click 'Get started'"
echo "3. Enable Email/Password authentication"
echo "4. Configure authorized domains if needed"

echo "Firebase deployment completed!"
