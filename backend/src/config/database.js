const mongoose = require('mongoose');
const logger = require('../utils/logger');

const connectDB = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      logger.warn('⚠️ No MongoDB URI provided, running without database');
      return null;
    }

    // Enhanced connection options for better reliability
    const options = {
      serverSelectionTimeoutMS: 10000, // 10 seconds timeout
      socketTimeoutMS: 45000, // 45 seconds socket timeout
      maxPoolSize: 10, // Maximum number of connections
      minPoolSize: 5, // Minimum number of connections
      maxIdleTimeMS: 30000, // Close connections after 30 seconds of inactivity
      family: 4, // Use IPv4, skip trying IPv6
    };

    logger.info('🔄 Attempting to connect to MongoDB...');
    const conn = await mongoose.connect(process.env.MONGODB_URI, options);
    
    logger.info(`🍃 MongoDB Connected Successfully: ${conn.connection.host}`);
    logger.info(`📊 Database: ${conn.connection.name}`);
    
    // Handle connection events
    mongoose.connection.on('error', (error) => {
      logger.error(`MongoDB connection error: ${error.message}`);
    });
    
    mongoose.connection.on('disconnected', () => {
      logger.warn('🔌 MongoDB disconnected');
    });
    
    mongoose.connection.on('reconnected', () => {
      logger.info('🔄 MongoDB reconnected');
    });
    
    return conn;
  } catch (error) {
    logger.error(`Database connection error: ${error.message}`);
    logger.warn('⚠️ Continuing without database connection...');
    // Don't exit the process, just continue without DB
    return null;
  }
};

// Graceful shutdown
process.on('SIGINT', async () => {
  try {
    await mongoose.connection.close();
    logger.info('🛑 MongoDB connection closed through app termination');
    process.exit(0);
  } catch (error) {
    logger.error(`Error during database disconnect: ${error.message}`);
    process.exit(1);
  }
});

module.exports = connectDB;
