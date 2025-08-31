# SafePath - Personal Safety Ecosystem

SafePath is a comprehensive personal safety application that combines AI-powered threat detection, real-time emergency response, and community safety features to create a smart guardian system for users. The platform provides intelligent route guidance, emergency detection with SOS activation, guardian network management, and community-driven incident reporting.

## 🚀 Features

### Core Safety Features
- **Intelligent Route Guidance** - AI-powered route suggestions based on crime data, street lighting, and historical safety incidents
- **Emergency Detection & SOS Activation** - One-tap emergency alerts with smart verification and AI-powered analysis
- **Guardian Network** - Personal safety network with real-time tracking and two-way communication
- **Community Safety Layer** - Incident reporting with fake report filtering and live safety heatmaps
- **Offline Safety** - Bluetooth mesh networking for emergencies without internet connectivity
- **AI-Powered Analysis** - OpenAI GPT-4 integration for threat assessment and safety recommendations

### Technical Features
- **Real-time Communication** via Socket.IO
- **Machine Learning** crime prediction models
- **Geospatial Analysis** with MongoDB 2dsphere indexing
- **Cross-platform Mobile App** built with React Native and Expo
- **Comprehensive Security** with JWT authentication, rate limiting, and validation
- **Scalable Architecture** ready for production deployment

## 🏗️ Architecture Overview

```
SafePath/
├── backend/                    # Node.js + Express.js API Server
│   ├── src/
│   │   ├── models/            # MongoDB schemas (User, Emergency, CrimeData, etc.)
│   │   ├── routes/            # API endpoints (auth, emergency, crime, etc.)
│   │   ├── services/          # Business logic (AI, crime analysis, notifications)
│   │   ├── socket/            # Socket.IO real-time handlers
│   │   ├── middleware/        # Authentication, validation, error handling
│   │   ├── config/            # Database and app configuration
│   │   └── utils/             # Helper utilities and logging
│   ├── data/                  # Crime datasets (CSV files)
│   ├── scripts/               # Data import and utility scripts
│   └── logs/                  # Application logs
│
├── frontend/                   # React Native + Expo Mobile App
│   ├── app/                   # File-based routing (Expo Router)
│   │   ├── (auth)/           # Authentication screens
│   │   ├── (onboarding)/     # Tutorial and setup screens
│   │   └── (app)/(tabs)/     # Main app with tab navigation
│   ├── src/
│   │   ├── services/         # API integration and device services
│   │   ├── hooks/            # Custom React hooks
│   │   ├── utils/            # Helper functions
│   │   └── config/           # App configuration
│   └── assets/               # Images, fonts, animations
```

### Technology Stack

**Backend:**
- **Runtime:** Node.js 18+
- **Framework:** Express.js
- **Database:** MongoDB with geospatial indexing
- **Real-time:** Socket.IO
- **AI Integration:** OpenAI GPT-4
- **Authentication:** JWT with bcrypt
- **Process Management:** PM2

**Frontend:**
- **Framework:** React Native 0.79.6
- **Platform:** Expo SDK 53
- **Navigation:** Expo Router with file-based routing
- **Maps:** React Native Maps with Google Places
- **Sensors:** Expo Sensors for device data
- **Offline:** Bluetooth mesh networking support

## 📊 Models and Data Used

### Crime Data Sources
The system uses multiple crime datasets to provide accurate safety analysis:

1. **Bengaluru Crime & Lighting Data** (`bengaluru_crime_lighting.csv`)
   - Crime incidents with street lighting correlation
   - Geospatial coordinates and incident types
   - **License:** Public domain government data

2. **Bengaluru Crime Records** (`Benguluru_crime.csv`)
   - Historical crime data with location details
   - Crime type categorization and severity levels
   - **License:** Open government data initiative

3. **Karnataka IPC Crimes 2024** (`ka_ipc_crimes_district_2024.csv`)
   - District-wise crime statistics
   - Indian Penal Code (IPC) crime classifications
   - **License:** Government of Karnataka open data

4. **State-wise Crime Statistics** (`Statewise_crime.csv`)
   - Comparative crime data across Indian states
   - Trend analysis and regional safety patterns
   - **License:** National Crime Records Bureau (NCRB) public data

### AI Models and Services

1. **OpenAI GPT-4** - Emergency situation analysis, threat assessment, and safety recommendations
   - **License:** Commercial license required (API key needed)
   - **Usage:** Audio/video analysis, incident validation, personalized safety tips

2. **Crime Prediction Model** - Custom ML model trained on historical crime data
   - **Algorithm:** Multi-factor risk assessment using geographical and temporal features
   - **Data Processing:** 1000+ crime records processed, 45 hotspots identified
   - **License:** Proprietary implementation based on open crime datasets

3. **Route Safety Scoring** - Geospatial analysis algorithm
   - **Factors:** Crime density, lighting scores, crowd patterns, time of day
   - **Implementation:** MongoDB geospatial queries with custom scoring algorithm

## 🛠️ Setup Instructions

### Prerequisites
- **Node.js** 18 or higher
- **MongoDB** 5.0 or higher (local or MongoDB Atlas)
- **OpenAI API Key** (for AI features)
- **Google Maps API Key** (for routing and places)
- **Android Studio** or **Xcode** (for mobile development)
- **Expo CLI** (`npm install -g @expo/cli`)

### Backend Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/FayazKhan2004/SafePath.git
   cd SafePath/backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   # Create .env file with the following variables:
   NODE_ENV=development
   PORT=3000
   MONGODB_URI=mongodb://localhost:27017/safepath
   JWT_SECRET=your-super-secret-jwt-key
   JWT_EXPIRE=30d
   BCRYPT_SALT_ROUNDS=12
   
   # AI Services
   OPENAI_API_KEY=your-openai-api-key
   OPENAI_MODEL=gpt-4
   
   # External APIs
   GOOGLE_MAPS_API_KEY=your-google-maps-api-key
   TWILIO_ACCOUNT_SID=your-twilio-sid
   TWILIO_AUTH_TOKEN=your-twilio-token
   
   # Email Configuration
   EMAIL_HOST=smtp.gmail.com
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-app-password
   ```

4. **Database Setup**
   ```bash
   # Ensure MongoDB is running, then:
   npm run setup:db
   ```

5. **Import Crime Data**
   ```bash
   # Import CSV crime datasets
   node scripts/importCrimeDataSimple.js
   ```

6. **Start Development Server**
   ```bash
   npm run dev
   ```

### Frontend Setup

1. **Navigate to frontend directory**
   ```bash
   cd ../frontend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure backend connection**
   ```bash
   # Update src/config/api.js with your backend URL
   export const API_BASE_URL = 'http://localhost:3000/api/v1';
   ```

4. **Start Expo development server**
   ```bash
   npx expo start
   ```

5. **Run on device/simulator**
   - **Android:** Press `a` in terminal or scan QR code with Expo Go
   - **iOS:** Press `i` in terminal or scan QR code with Expo Go
   - **Web:** Press `w` in terminal for web version

### Production Deployment

1. **Backend Deployment with PM2**
   ```bash
   # Install PM2 globally
   npm install -g pm2
   
   # Start backend with PM2
   cd backend
   pm2 start ecosystem.config.js --env production
   ```

2. **Mobile App Build**
   ```bash
   # Build for Android
   cd frontend
   npx expo build:android
   
   # Build for iOS
   npx expo build:ios
   ```

## 🔧 API Endpoints

### Authentication
- `POST /api/v1/auth/register` - User registration
- `POST /api/v1/auth/login` - User login
- `GET /api/v1/auth/me` - Get current user profile

### Emergency Management
- `POST /api/v1/emergency` - Create emergency alert
- `GET /api/v1/emergency` - Get user emergencies
- `PUT /api/v1/emergency/:id/status` - Update emergency status

### Route Safety Analysis
- `POST /api/v1/routes/analyze` - Analyze route safety score
- `POST /api/v1/routes/start` - Start journey tracking
- `PUT /api/v1/routes/:id/complete` - Complete journey

### AI Services
- `POST /api/v1/ai/analyze-emergency` - AI emergency analysis
- `POST /api/v1/ai/safety-tips` - Get personalized safety tips
- `POST /api/v1/ai/crime-prediction` - Predict crime risk for location

### Crime Data
- `GET /api/v1/crime/area` - Get crime data for specific area
- `GET /api/v1/crime/hotspots` - Get identified crime hotspots
- `GET /api/v1/crime/statistics` - Get crime statistics

### Guardian Network
- `GET /api/v1/guardians` - Get user's guardians
- `POST /api/v1/guardians/invite` - Invite guardian
- `DELETE /api/v1/guardians/:id` - Remove guardian

## ⚠️ Known Limitations and Risks

### Technical Limitations
1. **Data Coverage:** Crime data currently focused on Bengaluru and Karnataka regions
2. **AI Dependency:** Requires active OpenAI API for full AI features (costs apply)
3. **Network Dependency:** Some features require internet connectivity (offline mode limited)
4. **Device Requirements:** Sensors and location services need user permissions
5. **Battery Usage:** Real-time tracking and background services may impact battery life

### Safety and Privacy Risks
1. **Location Privacy:** App requires location access for safety features
2. **Data Sensitivity:** Emergency contacts and personal information are stored
3. **False Positives:** AI analysis may occasionally misinterpret situations
4. **Network Security:** Real-time communication depends on secure connections
5. **Third-party Dependencies:** Relies on external APIs (Google Maps, OpenAI)

### Operational Risks
1. **Response Time:** Emergency response depends on guardian availability and network
2. **Data Quality:** Crime predictions based on historical data accuracy
3. **Scalability:** Current architecture suitable for regional deployment
4. **Regulatory Compliance:** May require adjustments for different jurisdictions
5. **Maintenance:** Regular updates needed for crime data and AI model accuracy

### Mitigation Strategies
- **Encryption:** All sensitive data encrypted in transit and at rest
- **Backup Systems:** Multiple data sources and fallback mechanisms
- **User Education:** Clear privacy policies and feature explanations
- **Testing:** Comprehensive testing for emergency scenarios
- **Monitoring:** Real-time system health and performance monitoring

## 👥 Team and Contacts

### Development Team

**Lead Developer & Project Owner:**
- **Name:** Fayaz Khan
- **Role:** Full-stack Developer & System Architect
- **GitHub:** [@FayazKhan2004](https://github.com/FayazKhan2004)
- **Email:** [Contact via GitHub](https://github.com/FayazKhan2004)
- **Responsibilities:** Backend architecture, AI integration, crime analysis system, project management

### Repository Information
- **Repository:** [SafePath on GitHub](https://github.com/FayazKhan2004/SafePath)
- **Current Branch:** `dev` (Development)
- **License:** MIT License
- **Version:** 1.0.0

### Project Context
This project was developed as a comprehensive personal safety solution combining modern web technologies, AI capabilities, and mobile app development. The system demonstrates expertise in full-stack development, geospatial data analysis, real-time communication, and AI integration.

### Support and Contributions

**For Support:**
- Create an issue on the GitHub repository
- Check existing documentation and API guides
- Review the deployment and testing guides in the backend folder

**For Contributions:**
1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

**Code of Conduct:**
This project follows standard open-source contribution guidelines. Please ensure code quality, proper testing, and clear documentation for any contributions.

## 📜 License Information

### Project License
This project is licensed under the **MIT License** - see the LICENSE file for details.

### Third-party Licenses
- **OpenAI API:** Commercial license required for production use
- **Google Maps API:** Commercial license with usage limits
- **MongoDB:** Server Side Public License (SSPL)
- **React Native & Expo:** MIT License
- **Node.js Dependencies:** Various open-source licenses (see package.json)
- **Crime Data:** Public domain government datasets

### Data Attribution
Crime data sourced from:
- Government of Karnataka Open Data Initiative
- National Crime Records Bureau (NCRB)
- Bengaluru City Police Department public records

---

**Built with ❤️ for personal safety and community protection.**

*Last Updated: August 31, 2025*
