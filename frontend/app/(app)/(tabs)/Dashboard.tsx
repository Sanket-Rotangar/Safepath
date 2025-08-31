"use client"

import { Ionicons } from "@expo/vector-icons"
import * as Location from "expo-location"
import Constants from "expo-constants"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"
import MapView, { Marker, PROVIDER_GOOGLE, Circle } from "react-native-maps"
import { SafeAreaView } from "react-native-safe-area-context"
import { useFocusEffect } from "@react-navigation/native"

// Import UI components and theme
import { useTheme } from "../../../src/ui"

import { useSafetyData } from "../../../src/hooks/useSafety"
import { testBackendConnection } from "../../../src/utils/apiTest"

// Import location utilities
import {
  calculateDistance,
  calculateTravelTime,
  formatDistance,
  formatTravelTime,
} from "../../../src/utils/locationUtils"

// Environment variables configuration
const GOOGLE_PLACES_API_KEY =
  Constants.expoConfig?.extra?.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY || "AIzaSyC9gjU39305aCaT86b6rDWsqUaAnB9poho"
const API_BASE_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_API_BASE_URL || "http://localhost:3000"

console.log('🗺️  Google Maps API Key:', GOOGLE_PLACES_API_KEY ? 'Set' : 'Missing')
console.log('🔧 API Base URL:', API_BASE_URL)
console.log('📱 Expo Config:', {
  hasExtra: !!Constants.expoConfig?.extra,
  hasGoogleKey: !!Constants.expoConfig?.extra?.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY,
  platform: Platform.OS,
  apiKeyLength: GOOGLE_PLACES_API_KEY?.length || 0
})

// Validate Google Maps API Key
if (!GOOGLE_PLACES_API_KEY || GOOGLE_PLACES_API_KEY.length < 30) {
  console.error('🚨 Invalid Google Maps API Key detected!')
}

interface LocationData {
  latitude: number
  longitude: number
  latitudeDelta: number
  longitudeDelta: number
}

interface SearchResult {
  id: string
  name: string
  address: string
  latitude: number
  longitude: number
  distance?: number
  travelTime?: number
}

interface NearbyService {
  id: string
  name: string
  type: "hospital" | "police" | "fire_station" | "local_government_office"
  address: string
  latitude: number
  longitude: number
  distance: number
  phone?: string
  rating?: number
  isOpen?: boolean
  hours?: string
}

interface CrimeHotspot {
  id: string
  latitude: number
  longitude: number
  riskLevel: "low" | "medium" | "high"
  crimeCount: number
  crimeTypes: string[]
  radius: number
}

export default function Dashboard() {
  const mapRef = useRef<MapView>(null)
  const theme = useTheme()
  const lastLocationUpdate = useRef<number>(0)
  const locationUpdateTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [userLocation, setUserLocation] = useState<LocationData | null>(null)
  const [currentRegion, setCurrentRegion] = useState<LocationData | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedPlace, setSelectedPlace] = useState<SearchResult | null>(null)

  // New state for nearby services and dashboard features
  const [nearbyServices, setNearbyServices] = useState<NearbyService[]>([])
  const [loadingServices, setLoadingServices] = useState(false)
  const [crimeHotspots, setCrimeHotspots] = useState<CrimeHotspot[]>([])
  const [showServices, setShowServices] = useState(true)
  const [selectedServiceType, setSelectedServiceType] = useState<string>("all")
  const [refreshing, setRefreshing] = useState(false)
  const [currentAddress, setCurrentAddress] = useState<string>("")
  const [hasInitialized, setHasInitialized] = useState(false)
  const [followUser, setFollowUser] = useState(true) // add followUser state to control auto-recenter on location updates
  const [mapError, setMapError] = useState<string | null>(null)
  const [mapLoading, setMapLoading] = useState(true)
  const [mapReady, setMapReady] = useState(false)

  // Add safety data hook
  const { safetyData, refreshSafetyData } = useSafetyData(userLocation)

  const getCurrentAddress = useCallback(async () => {
    if (!userLocation) return

    try {
      const [address] = await Location.reverseGeocodeAsync({
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
      })

      if (address) {
        const formattedAddress = [address.name, address.street, address.city, address.region].filter(Boolean).join(", ")
        setCurrentAddress(formattedAddress)
      }
    } catch (error) {
      console.error("Error getting address:", error)
    }
  }, [userLocation])

  const searchGooglePlaces = useCallback(async (type: string, location: LocationData): Promise<NearbyService[]> => {
    try {
      // Use the Google Maps API key from environment variables
      const apiKey = GOOGLE_PLACES_API_KEY
      const radius = 5000 // 5km radius for relevant results

      if (!apiKey) {
        console.warn("Missing Google Places API key, using mock data")
        return getMockNearbyServices(type, location)
      }

      const placeTypeMap: { [key: string]: string } = {
        hospital: "hospital",
        police: "police",
        fire_station: "fire_station",
        local_government_office: "local_government_office",
      }

      // Use the Places API Nearby Search directly with proper CORS handling
      const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${location.latitude},${location.longitude}&radius=${radius}&type=${placeTypeMap[type]}&key=${apiKey}`

      const response = await fetch(url)

      if (!response.ok) {
        console.log("Google Places API error:", response.status)
        return getMockNearbyServices(type, location)
      }

      const data = await response.json()

      if (data.status === "OK" && data.results) {
        return data.results.slice(0, 3).map((place: any, index: number): NearbyService => {
          const distance = calculateDistance(
            { latitude: location.latitude, longitude: location.longitude },
            { latitude: place.geometry.location.lat, longitude: place.geometry.location.lng },
          )

          return {
            id: `${type}-${place.place_id}-${index}`,
            name: place.name,
            type: type as NearbyService["type"],
            address: place.vicinity || "",
            latitude: place.geometry.location.lat,
            longitude: place.geometry.location.lng,
            distance: distance,
            rating: place.rating,
            isOpen: place.opening_hours?.open_now,
          }
        })
      }

      return getMockNearbyServices(type, location)
    } catch (error) {
      console.error("Error searching Google Places:", error)
      return getMockNearbyServices(type, location)
    }
  }, [])

  const fetchNearbyServices = useCallback(async () => {
    if (!userLocation) return

    setLoadingServices(true)
    try {
      const allowedGovTypes = ["hospital", "police", "fire_station", "local_government_office"] as const
      const serviceTypes =
        selectedServiceType === "all"
          ? [...allowedGovTypes]
          : [selectedServiceType].filter((t) => (allowedGovTypes as readonly string[]).includes(t))

      const allServices: NearbyService[] = []

      for (const type of serviceTypes) {
        const services = await searchGooglePlaces(type, userLocation)
        allServices.push(...services)
      }

      // Deduplicate services based on coordinates
      const uniqueServices = allServices.reduce((unique: NearbyService[], service) => {
        const exists = unique.find(
          (s) => Math.abs(s.latitude - service.latitude) < 0.0001 && Math.abs(s.longitude - service.longitude) < 0.0001,
        )
        if (!exists) unique.push(service)
        return unique
      }, [])

      const withinRadius = uniqueServices.filter((s) => s.distance <= 5000)
      const sortedServices = withinRadius.sort((a, b) => a.distance - b.distance).slice(0, 20)

      setNearbyServices(sortedServices)
    } catch (error) {
      console.error("Error fetching nearby services:", error)
    } finally {
      setLoadingServices(false)
    }
  }, [userLocation, selectedServiceType, searchGooglePlaces])

  const fetchCrimeData = useCallback(async () => {
    if (!userLocation) return

    try {
      // Use the route that matches your backend API
      const response = await fetch(
        `${API_BASE_URL}/api/v1/crime/area?latitude=${userLocation.latitude}&longitude=${userLocation.longitude}&radius=5`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            // Add auth header if needed
            // 'Authorization': Bearer ${authToken},
          },
        },
      )

      if (response.ok) {
        const data = await response.json()
        if (data.success && data.data?.crimes) {
          // Process crime data into hotspots
          const hotspots = processCrimeDataToHotspots(data.data.crimes)
          setCrimeHotspots(hotspots)
        }
      } else {
        console.log("Crime API returned non-OK status:", response.status)
      }
    } catch (error) {
      console.error("Error fetching crime data:", error)
      // Set some mock data for testing
      setCrimeHotspots([
        {
          id: "mock-1",
          latitude: userLocation.latitude + 0.001,
          longitude: userLocation.longitude + 0.001,
          riskLevel: "medium",
          crimeCount: 5,
          crimeTypes: ["Theft", "Vandalism"],
          radius: 200,
        },
        {
          id: "mock-2",
          latitude: userLocation.latitude - 0.002,
          longitude: userLocation.longitude + 0.002,
          riskLevel: "high",
          crimeCount: 8,
          crimeTypes: ["Assault", "Theft"],
          radius: 300,
        },
      ])
    }
  }, [userLocation])

  // Initialize location only once on first mount
  useEffect(() => {
    if (!hasInitialized) {
      console.log('🚀 Dashboard mounting - initializing location...')
      initializeLocation()
      testBackendConnection().then((result) => {
        console.log("Backend connection test:", result)
      })
      setHasInitialized(true)
    }
  }, [hasInitialized])

  // Use focus effect to only refresh when screen is focused (not on every render)
  useFocusEffect(
    useCallback(() => {
      if (userLocation && hasInitialized) {
        // Only fetch data if it's been more than 2 minutes since last update
        const now = Date.now()
        if (now - lastLocationUpdate.current > 120000) {
          // 2 minutes
          fetchNearbyServices()
          fetchCrimeData()
          getCurrentAddress()
          lastLocationUpdate.current = now
        }
      }
    }, [userLocation, hasInitialized, fetchNearbyServices, fetchCrimeData, getCurrentAddress]),
  )

  // Debounced location updates to prevent constant refreshing
  const updateUserLocation = useCallback((newLocation: LocationData) => {
    if (locationUpdateTimer.current) {
      clearTimeout(locationUpdateTimer.current)
    }

    locationUpdateTimer.current = setTimeout(() => {
      setUserLocation(newLocation)
    }, 5000) // Wait 5 seconds before updating location
  }, [])

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (locationUpdateTimer.current) {
        clearTimeout(locationUpdateTimer.current)
      }
    }
  }, [])

  useEffect(() => {
    if (followUser && userLocation && mapRef.current) {
      mapRef.current.animateToRegion(userLocation, 1000)
    }
  }, [userLocation, followUser])

  const initializeLocation = async () => {
    try {
      console.log('📍 Starting location initialization...')
      setLoading(true)
      setMapLoading(true)
      
      const { status } = await Location.requestForegroundPermissionsAsync()
      console.log('📍 Location permission status:', status)
      
      if (status !== "granted") {
        console.warn('📍 Location permission denied')
        setMapError('Location permission is required to show the map properly.')
        // Set default location if permission denied
        const defaultRegion: LocationData = {
          latitude: 12.9716,
          longitude: 77.5946,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        }
        setCurrentRegion(defaultRegion)
        setUserLocation(defaultRegion)
        console.log('📍 Using default location:', defaultRegion)
        setLoading(false)
        // Don't set mapLoading to false here, let onMapReady handle it
        return
      }

      console.log('📍 Getting current position...')
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced, // Changed from High to Balanced for better reliability
        timeInterval: 15000, // Use timeInterval instead of timeout
      })
      
      console.log('📍 Location received:', location.coords)

      const initialRegion: LocationData = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      }

      console.log('📍 Setting initial region:', initialRegion)
      setUserLocation(initialRegion)
      setCurrentRegion(initialRegion)
      
      // Clear any previous errors
      setMapError(null)
      
    } catch (error) {
      console.error('📍 Error getting location:', error)
      setMapError('Unable to get your current location. Using default location.')
      
      // Fallback to default location
      const defaultRegion: LocationData = {
        latitude: 12.9716,
        longitude: 77.5946,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      }
      setCurrentRegion(defaultRegion)
      setUserLocation(defaultRegion)
      console.log('📍 Using fallback location:', defaultRegion)
    } finally {
      setLoading(false)
      console.log('📍 Location initialization complete')
      // Don't set mapLoading to false here, let onMapReady handle it
    }
  }

  const getMockNearbyServices = (type: string, location: LocationData): NearbyService[] => {
    const mockServices: NearbyService[] = []
    const baseDistance = 0.005 // About 500m
    const timestamp = Date.now()

    for (let i = 0; i < 2; i++) {
      const angle = Math.random() * 2 * Math.PI
      const distance = baseDistance * (1 + Math.random())

      mockServices.push({
        id: `mock-${type}-${timestamp}-${i}-${Math.random().toString(36).substr(2, 9)}`,
        name: `${type.charAt(0).toUpperCase() + type.slice(1).replace("_", " ")} ${i + 1}`,
        type: type as NearbyService["type"],
        address: "Sample Address",
        latitude: location.latitude + Math.cos(angle) * distance,
        longitude: location.longitude + Math.sin(angle) * distance,
        distance: distance * 111, // Convert to km approximately
        rating: 3.5 + Math.random() * 1.5,
        isOpen: Math.random() > 0.3,
      })
    }

    return mockServices
  }

  const processCrimeDataToHotspots = (crimes: any[]): CrimeHotspot[] => {
    // Group crimes by proximity and create hotspots
    const hotspots: CrimeHotspot[] = []
    const processedCoords = new Set()

    crimes.forEach((crime, index) => {
      const coordKey = `${crime.location.coordinates[1].toFixed(3)},${crime.location.coordinates[0].toFixed(3)}`

      if (!processedCoords.has(coordKey)) {
        processedCoords.add(coordKey)

        const nearbycrimes = crimes.filter(
          (c) =>
            calculateDistance(
              { latitude: crime.location.coordinates[1], longitude: crime.location.coordinates[0] },
              { latitude: c.location.coordinates[1], longitude: c.location.coordinates[0] },
            ) < 0.5, // Within 500m
        )

        const crimeCount = nearbycrimes.length
        const riskLevel = crimeCount >= 10 ? "high" : crimeCount >= 5 ? "medium" : "low"

        hotspots.push({
          id: `hotspot-${index}`,
          latitude: crime.location.coordinates[1],
          longitude: crime.location.coordinates[0],
          riskLevel,
          crimeCount,
          crimeTypes: [...new Set(nearbycrimes.map((c) => c.crimeType))],
          radius: Math.min(crimeCount * 50, 500), // Dynamic radius based on crime count
        })
      }
    })

    return hotspots
  }

  const handleRefresh = async () => {
    if (refreshing) return // Prevent multiple simultaneous refreshes

    setRefreshing(true)
    try {
      // Update the last refresh time
      lastLocationUpdate.current = Date.now()

      await Promise.all([fetchNearbyServices(), fetchCrimeData(), refreshSafetyData(), getCurrentAddress()])
    } catch (error) {
      console.error("Error refreshing data:", error)
    } finally {
      // Add a minimum refresh time to prevent rapid successive refreshes
      setTimeout(() => {
        setRefreshing(false)
      }, 1000)
    }
  }

  // Optimized location select to prevent unnecessary re-renders
  const handleLocationSelect = useCallback(
    (result: SearchResult) => {
      const newRegion: LocationData = {
        latitude: result.latitude,
        longitude: result.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }

      // Calculate distance and travel time if user location is available
      let updatedResult = { ...result }
      if (userLocation) {
        const distance = calculateDistance(
          { latitude: userLocation.latitude, longitude: userLocation.longitude },
          { latitude: result.latitude, longitude: result.longitude },
        )
        const travelTime = calculateTravelTime(distance)

        updatedResult = {
          ...result,
          distance,
          travelTime,
        }
      }

      setCurrentRegion(newRegion)
      mapRef.current?.animateToRegion(newRegion, 1000)
      setSearchQuery(result.name)
      setShowSearchResults(false)
      setSelectedPlace(updatedResult)
      Keyboard.dismiss()
    },
    [userLocation],
  )

  const handleServiceSelect = useCallback((service: NearbyService) => {
    const newRegion: LocationData = {
      latitude: service.latitude,
      longitude: service.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    }

    setCurrentRegion(newRegion)
    mapRef.current?.animateToRegion(newRegion, 1000)
  }, [])

  const getServiceIcon = (type: string) => {
    const icons: { [key: string]: string } = {
      hospital: "medical",
      police: "shield",
      fire_station: "flame",
      local_government_office: "business",
    }
    return icons[type] || "location"
  }

  const getServiceColor = (type: string) => {
    const colors: { [key: string]: string } = {
      hospital: "#EF4444",
      police: "#3B82F6",
      fire_station: "#F97316",
      local_government_office: "#6366F1",
    }
    return colors[type] || theme.colors.tint
  }

  const handleSearch = async (query: string) => {
    setSearchQuery(query)

    if (query.length < 2) {
      setSearchResults([])
      setShowSearchResults(false)
      return
    }

    setIsSearching(true)

    try {
      // Use Google Maps API key from environment variables
      const apiKey = GOOGLE_PLACES_API_KEY

      if (!apiKey) {
        console.warn("Missing Google Places API key, skipping text search")
        setSearchResults([])
        setShowSearchResults(false)
        setIsSearching(false)
        return
      }

      const location = userLocation ? `${userLocation.latitude},${userLocation.longitude}` : "12.9716,77.5946"
      const radius = "10000" // 10km radius

      // Use Text Search API with better parameters
      const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&location=${location}&radius=${radius}&key=${apiKey}`

      const response = await fetch(url)

      if (!response.ok) {
        console.log("Search API error:", response.status)
        setSearchResults([])
        setShowSearchResults(false)
        return
      }

      const data = await response.json()

      if (data.status === "OK" && data.results) {
        const places: SearchResult[] = data.results.slice(0, 5).map((place: any, index: number) => {
          const placeLocation = {
            latitude: place.geometry.location.lat,
            longitude: place.geometry.location.lng,
          }

          let distance = 0
          let travelTime = 0

          if (userLocation) {
            distance = calculateDistance(
              { latitude: userLocation.latitude, longitude: userLocation.longitude },
              placeLocation,
            )
            travelTime = calculateTravelTime(distance)
          }

          return {
            id: place.place_id || `place-${index}`,
            name: place.name,
            address: place.formatted_address || place.vicinity || "",
            latitude: placeLocation.latitude,
            longitude: placeLocation.longitude,
            distance,
            travelTime,
          }
        })

        setSearchResults(places)
        setShowSearchResults(true)
      } else if (data.status === "ZERO_RESULTS") {
        setSearchResults([])
        setShowSearchResults(false)
      } else {
        console.log("Search API status:", data.status)
        setSearchResults([])
        setShowSearchResults(false)
      }
    } catch (error) {
      console.error("Search error:", error)
      setSearchResults([])
      setShowSearchResults(false)
    } finally {
      setIsSearching(false)
    }
  }

  const goToCurrentLocation = async () => {
    console.log('🗺️ Go to current location triggered')
    if (userLocation && mapRef.current) {
      console.log('🗺️ Animating to user location:', userLocation)
      setFollowUser(true)
      mapRef.current.animateToRegion(userLocation, 1000)
    } else if (mapRef.current) {
      console.log('🗺️ No user location, getting fresh location...')
      try {
        const location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        })
        
        const newRegion: LocationData = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        }
        
        setUserLocation(newRegion)
        setCurrentRegion(newRegion)
        mapRef.current.animateToRegion(newRegion, 1000)
        console.log('🗺️ Got fresh location and animated:', newRegion)
      } catch (error) {
        console.error('🗺️ Error getting fresh location:', error)
        Alert.alert('Error', 'Unable to get your current location')
      }
    } else {
      console.warn('🗺️ No map ref or user location available')
    }
  }

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.tint} />
        <Text style={[styles.loadingText, { color: theme.colors.text.primary }]}>Getting your location...</Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {/* Map Error Overlay */}
      {mapError && (
        <View style={[styles.errorOverlay, { backgroundColor: theme.colors.background + 'E0' }]}>
          <View style={[styles.errorContainer, { backgroundColor: theme.colors.card, borderColor: '#EF4444' }]}>
            <Ionicons name="warning" size={32} color="#EF4444" />
            <Text style={[styles.errorTitle, { color: theme.colors.text.primary }]}>Map Error</Text>
            <Text style={[styles.errorMessage, { color: theme.colors.text.secondary }]}>{mapError}</Text>
            <TouchableOpacity 
              style={[styles.retryButton, { backgroundColor: theme.colors.tint }]}
              onPress={() => {
                setMapError(null)
                initializeLocation()
              }}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Map */}
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined} // Use Google provider only on Android
          region={
            currentRegion || {
              latitude: 12.9716,
              longitude: 77.5946,
              latitudeDelta: 0.02,
              longitudeDelta: 0.02,
            }
          }
          showsUserLocation={true}
          showsMyLocationButton={false}
          showsCompass={false}
          loadingEnabled={true}
          loadingBackgroundColor="#f4f4f5"
          loadingIndicatorColor="#18181b"
          onMapReady={() => {
            console.log('🗺️ Map ready - Starting map initialization')
            setMapError(null)
            setMapLoading(false)
            setMapReady(true)
            console.log('🗺️ Map state - Loading:', false, 'Ready:', true, 'UserLocation:', !!userLocation)
            
            // Ensure map renders properly with a slight delay
            setTimeout(() => {
              if (userLocation && mapRef.current) {
                console.log('🗺️ Auto-animating to user location:', userLocation)
                mapRef.current.animateToRegion(userLocation, 1500)
              } else if (currentRegion && mapRef.current) {
                console.log('🗺️ Auto-animating to current region:', currentRegion)
                mapRef.current.animateToRegion(currentRegion, 1500)
              }
            }, 1000)
          }}
          onMapLoaded={() => {
            console.log('🗺️ Map loaded successfully')
            setMapError(null)
          }}
          onRegionChangeComplete={(region) => {
            setCurrentRegion(region)
          }}
          onUserLocationChange={(event) => {
            if (event.nativeEvent.coordinate) {
              const { latitude, longitude } = event.nativeEvent.coordinate
              const newLocation = {
                latitude,
                longitude,
                latitudeDelta: 0.02,
                longitudeDelta: 0.02,
              }

              // Only update if location has changed significantly (more than 100 meters)
              if (userLocation) {
                const distance = calculateDistance(
                  { latitude: userLocation.latitude, longitude: userLocation.longitude },
                  { latitude, longitude },
                )

                // Only update if moved more than 100 meters
                if (distance > 0.1) {
                  updateUserLocation(newLocation)
                }
              } else {
                updateUserLocation(newLocation)
              }
            }
          }}
          mapType="standard"
          showsBuildings={true}
          showsIndoors={false}
          showsTraffic={false}
          followsUserLocation={false}
          zoomEnabled={true}
          scrollEnabled={true}
          pitchEnabled={true}
          rotateEnabled={true}
          minZoomLevel={3}
          maxZoomLevel={20}
          // Add these properties for better compatibility
          cacheEnabled={Platform.OS === 'android'}
          customMapStyle={[]} // Use default style
        >
          {/* Nearby services markers */}
          {nearbyServices.map((service, index) => (
            <Marker
              key={`service-${service.type}-${index}-${service.latitude}-${service.longitude}`}
              coordinate={{
                latitude: service.latitude,
                longitude: service.longitude,
              }}
              title={service.name}
              description={`${service.address} • ${formatDistance(service.distance)}`}
              onPress={() => handleServiceSelect(service)}
            >
              <View style={[styles.serviceMarker, { backgroundColor: getServiceColor(service.type) }]}>
                <Ionicons name={getServiceIcon(service.type) as any} size={16} color="white" />
              </View>
            </Marker>
          ))}

          {/* Crime hotspots */}
          {crimeHotspots.map((hotspot) => (
            <Circle
              key={hotspot.id}
              center={{
                latitude: hotspot.latitude,
                longitude: hotspot.longitude,
              }}
              radius={hotspot.radius}
              strokeWidth={2}
              strokeColor={
                hotspot.riskLevel === "high" ? "#EF4444" : hotspot.riskLevel === "medium" ? "#F59E0B" : "#10B981"
              }
              fillColor={
                (hotspot.riskLevel === "high" ? "#EF4444" : hotspot.riskLevel === "medium" ? "#F59E0B" : "#10B981") + "20"
              }
            />
          ))}
        </MapView>
        
        {/* Map Loading Overlay */}
        {(mapLoading || loading) && (
          <View style={styles.mapLoadingOverlay}>
            <ActivityIndicator size="large" color="#18181b" />
            <Text style={styles.mapLoadingText}>
              {loading ? 'Getting your location...' : 'Loading map...'}
            </Text>
            {mapError && (
              <>
                <Text style={[styles.mapLoadingText, { color: '#ef4444', fontSize: 14, marginTop: 8 }]}>
                  {mapError}
                </Text>
                <TouchableOpacity 
                  style={styles.retryMapButton}
                  onPress={() => {
                    setMapError(null)
                    setMapLoading(true)
                    initializeLocation()
                  }}
                >
                  <Text style={styles.retryMapButtonText}>Retry</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
      </View>

      {/* Debug Panel (only show if map not ready after 10 seconds) */}
      {!mapReady && !loading && (
        <View style={styles.debugPanel}>
          <Text style={styles.debugTitle}>Map Debug Info</Text>
          <Text style={styles.debugText}>Platform: {Platform.OS}</Text>
          <Text style={styles.debugText}>API Key: {GOOGLE_PLACES_API_KEY ? '✓ Valid' : '✗ Missing'}</Text>
          <Text style={styles.debugText}>User Location: {userLocation ? '✓ Available' : '✗ None'}</Text>
          <Text style={styles.debugText}>Current Region: {currentRegion ? '✓ Set' : '✗ None'}</Text>
          <Text style={styles.debugText}>Map Ready: {mapReady ? '✓ Yes' : '✗ No'}</Text>
          <Text style={styles.debugText}>Map Loading: {mapLoading ? '✓ Yes' : '✗ No'}</Text>
          {mapError && <Text style={[styles.debugText, { color: '#ef4444' }]}>Error: {mapError}</Text>}
          
          <TouchableOpacity 
            style={styles.debugButton}
            onPress={() => {
              console.log('🔎 Manual map reset triggered')
              setMapLoading(true)
              setMapReady(false)
              setMapError(null)
              initializeLocation()
            }}
          >
            <Text style={styles.debugButtonText}>Reset Map</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Map Error Overlay */}
      {mapError && (
        <View style={styles.mapErrorOverlay}>
          <View style={[styles.mapErrorContainer, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <Ionicons name="warning" size={24} color="#EF4444" />
            <Text style={[styles.mapErrorTitle, { color: theme.colors.text.primary }]}>Map Loading Issue</Text>
            <Text style={[styles.mapErrorText, { color: theme.colors.text.secondary }]}>{mapError}</Text>
            <TouchableOpacity 
              onPress={() => {
                setMapError(null)
                initializeLocation()
              }}
              style={[styles.retryButton, { backgroundColor: theme.colors.tint }]}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Overlay UI */}
      <SafeAreaView style={styles.overlayContainer}>
        {/* Top Section with Search and Current Location */}
        <View style={[styles.topSection, { backgroundColor: theme.colors.background + "00" }]}>
          {/* Single compact row with all essential info */}
          <View style={styles.compactTopRow}>
            {/* Safety Badge */}
            <View style={[styles.compactBadge, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <Ionicons 
                name="shield-checkmark" 
                size={16} 
                color={safetyData?.riskLevel === 'high' ? '#EF4444' : 
                       safetyData?.riskLevel === 'medium' ? '#F59E0B' : '#10B981'} 
              />
              <Text style={[styles.compactBadgeText, { 
                color: safetyData?.riskLevel === 'high' ? '#EF4444' : 
                       safetyData?.riskLevel === 'medium' ? '#F59E0B' : '#10B981'
              }]}>
                {safetyData?.riskLevel ? String(safetyData.riskLevel).toUpperCase() : 'SAFE'}
              </Text>
            </View>

            {/* Current Location Display */}
            {currentAddress && (
              <View style={[styles.locationDisplay, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                <Ionicons name="location" size={14} color={theme.colors.text.secondary} />
                <Text style={[styles.locationText, { color: theme.colors.text.secondary }]} numberOfLines={1}>
                  {currentAddress.split(',')[0]}
                </Text>
              </View>
            )}

            {/* Recenter button */}
            <TouchableOpacity
              onPress={goToCurrentLocation}
              style={[styles.compactButton, { backgroundColor: theme.colors.tint }]}
              accessibilityRole="button"
              accessibilityLabel="Recenter to current location"
            >
              <Ionicons name="locate" size={16} color="white" />
            </TouchableOpacity>

            {/* Refresh button */}
            <TouchableOpacity
              onPress={handleRefresh}
              style={[styles.compactButton, { backgroundColor: refreshing ? theme.colors.text.secondary : theme.colors.card, borderColor: theme.colors.border, borderWidth: 1 }]}
              disabled={refreshing}
              accessibilityRole="button"
              accessibilityLabel="Refresh data"
            >
              {refreshing ? (
                <ActivityIndicator size="small" color={theme.colors.background} />
              ) : (
                <Ionicons name="refresh" size={16} color={theme.colors.tint} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Enhanced Services Panel */}
        {showServices && (
          <View
            style={[
              styles.servicesPanel,
              { backgroundColor: theme.colors.card, borderColor: theme.colors.border, ...theme.shadows.md },
            ]}
          >
            {/* Streamlined Header */}
            <View style={styles.servicesPanelHeader}>
              <View style={styles.headerWithIcon}>
                <View style={[styles.headerIcon, { backgroundColor: theme.colors.tint + "15" }]}>
                  <Ionicons name="business" size={18} color={theme.colors.tint} />
                </View>
                <View>
                  <Text style={[styles.servicesPanelTitle, { color: theme.colors.text.primary }]}>
                    Nearby Services
                  </Text>
                  <Text style={[styles.servicesPanelSubtitle, { color: theme.colors.text.secondary }]}>
                    {nearbyServices.length} services found
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowServices(false)}
                style={[styles.closeButton, { backgroundColor: theme.colors.text.secondary + "15" }]}
                accessibilityRole="button"
                accessibilityLabel="Hide nearby services"
              >
                <Ionicons name="chevron-down" size={18} color={theme.colors.text.secondary} />
              </TouchableOpacity>
            </View>

            {/* Compact Filter Pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterContainer}>
              {[
                { key: "all", label: "All", icon: "apps" },
                { key: "hospital", label: "Medical", icon: "medical" },
                { key: "police", label: "Police", icon: "shield" },
                { key: "fire_station", label: "Fire", icon: "flame" },
                { key: "local_government_office", label: "Govt", icon: "business" },
              ].map((filter) => (
                <TouchableOpacity
                  key={filter.key}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: selectedServiceType === filter.key ? theme.colors.tint : "transparent",
                      borderColor: theme.colors.tint,
                    },
                  ]}
                  onPress={() => setSelectedServiceType(filter.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter: ${filter.label}`}
                >
                  <Ionicons 
                    name={filter.icon as any} 
                    size={14} 
                    color={selectedServiceType === filter.key ? "white" : theme.colors.tint} 
                  />
                  <Text
                    style={[
                      styles.filterPillText,
                      {
                        color: selectedServiceType === filter.key ? "white" : theme.colors.tint,
                      }
                    ]}
                  >
                    {filter.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Enhanced Services List */}
            {loadingServices ? (
              <View style={styles.loadingServicesContainer}>
                <ActivityIndicator size="small" color={theme.colors.tint} />
                <Text style={[styles.loadingServicesText, { color: theme.colors.text.secondary }]}>
                  Finding services...
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.servicesList}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    colors={[theme.colors.tint]}
                    tintColor={theme.colors.tint}
                  />
                }
              >
                {nearbyServices.map((service, index) => (
                  <TouchableOpacity
                    key={service.id}
                    style={[styles.enhancedServiceItem, { borderBottomColor: theme.colors.border + "20" }]}
                    onPress={() => handleServiceSelect(service)}
                  >
                    <View style={[styles.serviceIconContainer, { backgroundColor: getServiceColor(service.type) + "15" }]}>
                      <Ionicons
                        name={getServiceIcon(service.type) as any}
                        size={18}
                        color={getServiceColor(service.type)}
                      />
                    </View>
                    <View style={styles.serviceMainInfo}>
                      <View style={styles.serviceHeader}>
                        <Text style={[styles.serviceName, { color: theme.colors.text.primary }]} numberOfLines={1}>
                          {service.name}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                          <Ionicons name="walk" size={12} color={theme.colors.text.secondary} />
                          <Text style={[styles.serviceDistanceText, { color: theme.colors.text.secondary }]}>
                            {formatDistance(service.distance)}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.serviceAddress, { color: theme.colors.text.secondary }]} numberOfLines={1}>
                        {service.address}
                      </Text>
                      <View style={styles.serviceMetadata}>
                        {service.rating && (
                          <View style={styles.ratingBadge}>
                            <Ionicons name="star" size={11} color="#F59E0B" />
                            <Text style={[styles.serviceRating, { color: theme.colors.text.secondary }]}>
                              {service.rating.toFixed(1)}
                            </Text>
                          </View>
                        )}
                        {service.isOpen !== undefined && (
                          <View style={[styles.statusBadge, { 
                            backgroundColor: service.isOpen ? "#10B981" + "20" : "#EF4444" + "20" 
                          }]}>
                            <View style={[styles.statusDot, { 
                              backgroundColor: service.isOpen ? "#10B981" : "#EF4444" 
                            }]} />
                            <Text style={[styles.serviceStatus, { 
                              color: service.isOpen ? "#10B981" : "#EF4444" 
                            }]}>
                              {service.isOpen ? "Open" : "Closed"}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
                {nearbyServices.length === 0 && !loadingServices && (
                  <View style={styles.noServicesContainer}>
                    <Ionicons name="location-outline" size={48} color={theme.colors.text.secondary} />
                    <Text style={[styles.noServicesText, { color: theme.colors.text.secondary }]}>
                      No services found nearby
                    </Text>
                    <Text style={[styles.noServicesSubtext, { color: theme.colors.text.secondary }]}>
                      Try adjusting your filters or location
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        )}

       

        {/* Floating Services Toggle Button */}
        {!showServices && (
          <TouchableOpacity
            style={[
              styles.toggleServicesButton,
              { backgroundColor: theme.colors.card, borderColor: theme.colors.border, ...theme.shadows.md },
            ]}
            onPress={() => setShowServices(true)}
          >
            <Ionicons name="business" size={20} color={theme.colors.tint} />
          </TouchableOpacity>
        )}

        {/* Selected Place Info Panel */}
        {selectedPlace && (
          <View
            style={[
              styles.placeInfoPanel,
              { backgroundColor: theme.colors.card, borderColor: theme.colors.border, ...theme.shadows.md },
            ]}
          >
            <View style={styles.placeInfoHeader}>
              <View style={styles.placeInfoContent}>
                <Text style={[styles.placeInfoName, { color: theme.colors.text.primary }]} numberOfLines={1}>
                  {selectedPlace.name}
                </Text>
                <Text style={[styles.placeInfoAddress, { color: theme.colors.text.secondary }]} numberOfLines={2}>
                  {selectedPlace.address}
                </Text>
                {selectedPlace.distance && (
                  <View style={styles.placeInfoDistance}>
                    <Ionicons name="walk" size={14} color={theme.colors.text.secondary} />
                    <Text style={[styles.placeInfoDistanceText, { color: theme.colors.text.secondary }]}>
                      {formatDistance(selectedPlace.distance)} • {formatTravelTime(selectedPlace.travelTime || 0)}
                    </Text>
                  </View>
                )}
              </View>
              <TouchableOpacity
                style={[styles.closeButton, { backgroundColor: theme.colors.text.secondary + "20" }]}
                onPress={() => setSelectedPlace(null)}
              >
                <Ionicons name="close" size={18} color={theme.colors.text.secondary} />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    width: "100%",
    height: "100%",
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  mapLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#f4f4f5',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  mapLoadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '500',
  },
  retryMapButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#18181b',
    borderRadius: 8,
  },
  retryMapButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  debugPanel: {
    position: 'absolute',
    top: 100,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 8,
    padding: 12,
    maxWidth: 200,
    zIndex: 1000,
  },
  debugTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  debugText: {
    color: '#fff',
    fontSize: 12,
    marginBottom: 4,
  },
  debugButton: {
    marginTop: 8,
    padding: 8,
    backgroundColor: '#18181b',
    borderRadius: 4,
    alignItems: 'center',
  },
  debugButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  overlayContainer: {
    position: "absolute",
    top: -10,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: "box-none",
  },
  topSection: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  compactTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 40,
  },
  compactBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 4,
  },
  compactBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  locationDisplay: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 4,
  },
  locationText: {
    fontSize: 12,
    fontWeight: "500",
    flex: 1,
  },
  compactButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  refreshButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  searchContainer: {
    flex: 1,
    position: "relative",
  },
  searchInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    height: 48,
    paddingHorizontal: 16,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    height: "100%",
  },
  clearButton: {
    marginLeft: 8,
  },
  searchLoading: {
    marginLeft: 8,
  },
  searchResultsContainer: {
    position: "absolute",
    top: 52,
    left: 0,
    right: 0,
    borderRadius: 12,
    borderWidth: 1,
    maxHeight: 200,
    zIndex: 1000,
  },
  searchResultItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  searchResultIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  searchResultText: {
    flex: 1,
    marginLeft: 12,
  },
  searchResultName: {
    fontSize: 16,
    fontWeight: "500",
  },
  searchResultAddress: {
    fontSize: 14,
    marginTop: 2,
  },
  distanceContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  distanceText: {
    fontSize: 12,
    marginLeft: 4,
    fontWeight: "500",
  },
  compassButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 0,
  },

  // Service marker styles
  serviceMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "white",
  },

  // Services panel
  servicesPanel: {
    position: "absolute",
    bottom: 90,
    left: 16,
    right: 16,
    borderRadius: 16,
    borderWidth: 1,
    maxHeight: 300,
    pointerEvents: "auto",
  },
  servicesPanelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.08)",
  },
  headerWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  servicesPanelTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  servicesPanelSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  // Enhanced service styles for new UI
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginRight: 8,
    gap: 4,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: "600",
  },
  enhancedServiceItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  serviceIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  serviceMainInfo: {
    flex: 1,
  },
  serviceHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  serviceDistanceText: {
    fontSize: 11,
    fontWeight: "600",
  },
  serviceMetadata: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  noServicesSubtext: {
    marginTop: 4,
    fontSize: 12,
  },
  filterContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: "500",
  },
  servicesList: {
    maxHeight: 180,
    paddingHorizontal: 16,
  },
  serviceItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  serviceIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  serviceInfo: {
    flex: 1,
  },
  serviceName: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 2,
  },
  serviceAddress: {
    fontSize: 14,
    marginBottom: 4,
  },
  serviceDetails: {
    flexDirection: "row",
    alignItems: "center",
  },
  serviceDistance: {
    fontSize: 12,
  },
  serviceDivider: {
    marginHorizontal: 6,
  },
  ratingContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  serviceRating: {
    fontSize: 12,
    marginLeft: 2,
  },
  serviceStatus: {
    fontSize: 12,
    fontWeight: "500",
  },
  loadingServicesContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  loadingServicesText: {
    marginLeft: 8,
    fontSize: 14,
  },
  noServicesContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 40,
  },
  noServicesText: {
    marginTop: 8,
    fontSize: 14,
  },

  // Emergency button
  emergencyButton: {
    position: "absolute",
    bottom: 30,
    right: 16,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "auto",
    elevation: 8,
  },
  emergencyButtonText: {
    color: "white",
    fontSize: 10,
    fontWeight: "800",
    marginTop: 2,
  },

  // Toggle button
  toggleServicesButton: {
    position: "absolute",
    bottom: 150,
    right: 16,
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "auto",
  },

  // Place info panel
  placeInfoPanel: {
    position: "absolute",
    bottom: 90,
    left: 16,
    right: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    pointerEvents: "auto",
  },
  placeInfoHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  placeInfoContent: {
    flex: 1,
  },
  placeInfoName: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 4,
  },
  placeInfoAddress: {
    fontSize: 14,
    marginBottom: 8,
    lineHeight: 20,
  },
  placeInfoDistance: {
    flexDirection: "row",
    alignItems: "center",
  },
  placeInfoDistanceText: {
    fontSize: 14,
    fontWeight: "500",
    marginLeft: 6,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },

  // Error overlay styles
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  errorContainer: {
    borderRadius: 16,
    borderWidth: 2,
    padding: 24,
    alignItems: 'center',
    maxWidth: 300,
    width: '100%',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  
  // Map Error Overlay Styles
  mapErrorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  mapErrorContainer: {
    margin: 20,
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    maxWidth: 300,
  },
  mapErrorTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 8,
  },
  mapErrorText: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
})
