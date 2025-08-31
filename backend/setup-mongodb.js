#!/usr/bin/env node

/**
 * MongoDB Atlas Setup Helper
 * This script guides you through setting up MongoDB Atlas for your SafePath application
 */

const readline = require('readline');
const fs = require('fs');
const path = require('path');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log(`
🚀 SafePath MongoDB Atlas Setup
================================

This script will help you configure MongoDB Atlas for your SafePath application.

Prerequisites:
1. Create a free MongoDB Atlas account at: https://cloud.mongodb.com/
2. Create a new cluster (M0 Sandbox - Free tier)
3. Set up database access and network access

Let's get started!
`);

function askQuestion(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
}

async function setupMongoDB() {
  try {
    console.log('\n📋 Step 1: Database Information');
    
    const hasAccount = await askQuestion('Do you have a MongoDB Atlas account? (y/n): ');
    
    if (hasAccount.toLowerCase() !== 'y') {
      console.log(`
🌐 Please create a MongoDB Atlas account:
1. Go to: https://cloud.mongodb.com/
2. Sign up for a free account
3. Create a new project
4. Create a cluster (choose M0 Sandbox - Free tier)
5. Come back here when done

`);
      process.exit(0);
    }
    
    console.log('\n🔗 Step 2: Connection String');
    console.log('In your MongoDB Atlas dashboard:');
    console.log('1. Click "Connect" on your cluster');
    console.log('2. Choose "Connect your application"');
    console.log('3. Copy the connection string');
    console.log('   It should look like: mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/<dbname>');
    
    const connectionString = await askQuestion('\nPaste your connection string here: ');
    
    if (!connectionString.includes('mongodb+srv://')) {
      console.log('❌ Invalid connection string. Please make sure it starts with "mongodb+srv://"');
      process.exit(1);
    }
    
    // Update .env file
    const envPath = path.join(__dirname, '.env');
    let envContent = fs.readFileSync(envPath, 'utf8');
    
    // Replace the MongoDB URI line
    const updatedContent = envContent.replace(
      /MONGODB_URI=.*/,
      `MONGODB_URI=${connectionString}`
    );
    
    fs.writeFileSync(envPath, updatedContent);
    
    console.log('\n✅ Configuration updated!');
    console.log('📁 Updated .env file with your MongoDB Atlas connection string');
    
    // Test connection
    console.log('\n🧪 Testing connection...');
    const testConnection = require('./test-db-connection');
    
  } catch (error) {
    console.error('\n❌ Setup failed:', error.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

async function showManualInstructions() {
  console.log(`
📖 Manual Setup Instructions:
=============================

1. Create MongoDB Atlas Account:
   - Go to: https://cloud.mongodb.com/
   - Sign up for free

2. Create a Cluster:
   - Click "Build a Database"
   - Choose "M0 Sandbox" (Free tier)
   - Select cloud provider and region
   - Click "Create Cluster"

3. Database Access:
   - Go to "Database Access"
   - Click "Add New Database User"
   - Create username and password
   - Select "Read and write to any database"

4. Network Access:
   - Go to "Network Access"
   - Click "Add IP Address"
   - Click "Allow Access from Anywhere" (for development)

5. Get Connection String:
   - Go to "Database"
   - Click "Connect" on your cluster
   - Choose "Connect your application"
   - Copy the connection string
   - Update MONGODB_URI in your .env file

6. Test:
   - Run: npm run test:db
   - Or: node test-db-connection.js

`);
}

// Check command line arguments
if (process.argv.includes('--manual')) {
  showManualInstructions();
  process.exit(0);
}

setupMongoDB();