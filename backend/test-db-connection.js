// Load environment variables
require('dotenv').config();

const connectDB = require('./src/config/database');
const mongoose = require('mongoose');

async function testConnection() {
  console.log('🔍 Testing database connection...');
  console.log('📍 MongoDB URI:', process.env.MONGODB_URI ? 'Set' : 'Not set');
  
  try {
    const connection = await connectDB();
    
    if (connection) {
      console.log('✅ Database connection successful!');
      console.log(`📊 Connected to: ${connection.connection.host}`);
      console.log(`🏷️  Database: ${connection.connection.name}`);
      
      // Test a simple operation
      const collections = await mongoose.connection.db.listCollections().toArray();
      console.log(`📋 Available collections: ${collections.length}`);
      
      await mongoose.connection.close();
      console.log('🔐 Connection closed');
    } else {
      console.log('⚠️  No database connection (running in fallback mode)');
    }
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
  }
  
  process.exit(0);
}

testConnection();