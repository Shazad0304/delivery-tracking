import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Platform,
  PermissionsAndroid,
  AppState,
} from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { ref as dbRef, set } from 'firebase/database';
import { db, rtdb } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import { COLORS } from '../config/constants';
import StatusBadge from '../components/StatusBadge';

function getDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValidCoord(c) {
  return (
    c &&
    typeof c.latitude === 'number' &&
    typeof c.longitude === 'number' &&
    Number.isFinite(c.latitude) &&
    Number.isFinite(c.longitude)
  );
}

export default function RiderOrderDetailScreen({ route, navigation }) {
  const { user } = useAuth();
  const { orderId } = route.params || {};
  const [order, setOrder] = useState(null);
  const [pickupCoords, setPickupCoords] = useState(null);
  const [deliveryCoords, setDeliveryCoords] = useState(null);
  const [riderCoords, setRiderCoords] = useState(null);
  const [distanceKm, setDistanceKm] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const mapRef = useRef(null);
  const locationWatchRef = useRef(null);

  useEffect(() => {
    if (!orderId) return;
    const unsub = onSnapshot(doc(db, 'orders', orderId), (snap) => {
      if (snap.exists()) setOrder({ id: snap.id, ...snap.data() });
      else setOrder(null);
    }, () => setOrder(null));
    return () => unsub();
  }, [orderId]);

  // GPS tracking: updates rider's own marker on the map and writes to RTDB
  // Uses both watchPosition AND a foreground interval so RTDB gets updates even when rider is stationary
  useEffect(() => {
    if (!user?.uid) return;
    const uid = user.uid;
    let foregroundInterval = null;
    let appStateSub = null;

    const writeLocationToRTDB = (latitude, longitude) => {
      setRiderCoords({ latitude, longitude });
      set(dbRef(rtdb, `riderLocations/${uid}`), {
        lat: latitude,
        lng: longitude,
        timestamp: Date.now(),
      }).catch(() => {});
    };

    const sendLocationToRTDB = () => {
      Geolocation.getCurrentPosition(
        (pos) => writeLocationToRTDB(pos.coords.latitude, pos.coords.longitude),
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );
    };

    const startForegroundInterval = () => {
      if (foregroundInterval) clearInterval(foregroundInterval);
      foregroundInterval = setInterval(sendLocationToRTDB, 10000);
    };

    const stopForegroundInterval = () => {
      if (foregroundInterval) {
        clearInterval(foregroundInterval);
        foregroundInterval = null;
      }
    };

    const startTracking = async () => {
      try {
        if (Platform.OS === 'android') {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
          );
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) return;
        }
        if (Platform.OS === 'ios') {
          const auth = await Geolocation.requestAuthorization({ authorizationLevel: 'whenInUse' });
          if (auth !== 'granted') return;
        }
      } catch {
        return;
      }

      sendLocationToRTDB();
      locationWatchRef.current = Geolocation.watchPosition(
        (position) => writeLocationToRTDB(position.coords.latitude, position.coords.longitude),
        () => {},
        { enableHighAccuracy: true, distanceFilter: 5, interval: 4000, fastestInterval: 2000 }
      );
      startForegroundInterval();
      appStateSub = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') {
          startForegroundInterval();
          sendLocationToRTDB();
        } else {
          stopForegroundInterval();
        }
      });
    };

    startTracking();

    return () => {
      appStateSub?.remove?.();
      stopForegroundInterval();
      if (locationWatchRef.current !== null) {
        Geolocation.clearWatch(locationWatchRef.current);
        locationWatchRef.current = null;
      }
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!order) return;
    const storedPickup = order.pickupCoords && typeof order.pickupCoords.latitude === 'number' && typeof order.pickupCoords.longitude === 'number'
      ? { latitude: order.pickupCoords.latitude, longitude: order.pickupCoords.longitude }
      : null;
    const storedDelivery = order.deliveryCoords && typeof order.deliveryCoords.latitude === 'number' && typeof order.deliveryCoords.longitude === 'number'
      ? { latitude: order.deliveryCoords.latitude, longitude: order.deliveryCoords.longitude }
      : null;
    setPickupCoords(storedPickup);
    setDeliveryCoords(storedDelivery);
    if (storedPickup && storedDelivery) {
      setDistanceKm(getDistanceKm(storedPickup.latitude, storedPickup.longitude, storedDelivery.latitude, storedDelivery.longitude));
    } else {
      setDistanceKm(null);
    }
  }, [order?.pickupCoords, order?.deliveryCoords]);

  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    const validCoords = [pickupCoords, deliveryCoords, riderCoords].filter(isValidCoord);
    if (validCoords.length < 2) return;
    const timer = setTimeout(() => {
      try {
        if (mapRef.current && validCoords.length >= 2) {
          mapRef.current.fitToCoordinates(validCoords, {
            edgePadding: { top: 60, right: 50, bottom: 200, left: 50 },
            animated: true,
          });
        }
      } catch (e) {
        // ignore native map errors
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [pickupCoords, deliveryCoords, riderCoords, mapReady]);

  const handleStartDelivery = async () => {
    if (!orderId || updating) return;
    setUpdating(true);
    try {
      await updateDoc(doc(db, 'orders', orderId), { status: 'in_progress' });
    } catch (err) {}
    finally {
      setUpdating(false);
    }
  };

  const handleMarkDelivered = async () => {
    if (!orderId || updating) return;
    setUpdating(true);
    try {
      await updateDoc(doc(db, 'orders', orderId), { status: 'delivered' });
    } catch (err) {}
    finally {
      setUpdating(false);
    }
  };

  const openMapsDirections = () => {
    const address = order?.deliveryAddress || '';
    const url = Platform.select({
      ios: `maps:0,0?daddr=${encodeURIComponent(address)}`,
      android: `google.navigation:q=${encodeURIComponent(address)}`,
    });
    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`);
    });
  };

  if (!order) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading order...</Text>
      </View>
    );
  }

  const mapCoords = [pickupCoords, deliveryCoords].filter(Boolean);
  const hasMapCoords = mapCoords.length > 0;
  let initialLat = 37.78825;
  let initialLng = -122.4324;
  let initialDelta = 0.0922;
  if (pickupCoords && deliveryCoords) {
    initialLat = (pickupCoords.latitude + deliveryCoords.latitude) / 2;
    initialLng = (pickupCoords.longitude + deliveryCoords.longitude) / 2;
    const latSpan = Math.abs(pickupCoords.latitude - deliveryCoords.latitude);
    const lngSpan = Math.abs(pickupCoords.longitude - deliveryCoords.longitude);
    initialDelta = Math.max(0.01, Math.max(latSpan, lngSpan) * 2.2);
  } else if (pickupCoords) {
    initialLat = pickupCoords.latitude;
    initialLng = pickupCoords.longitude;
  } else if (deliveryCoords) {
    initialLat = deliveryCoords.latitude;
    initialLng = deliveryCoords.longitude;
  }

  return (
    <View style={styles.container}>
      <View style={styles.mapWrap}>
        {!hasMapCoords ? (
          <View style={styles.mapPlaceholder}>
            <Text style={styles.mapPlaceholderText}>Map not available for this order</Text>
          </View>
        ) : (
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFillObject}
            provider={PROVIDER_GOOGLE}
            initialRegion={{
              latitude: initialLat,
              longitude: initialLng,
              latitudeDelta: initialDelta,
              longitudeDelta: initialDelta,
            }}
            onMapReady={() => setMapReady(true)}
          >
          {pickupCoords && isValidCoord(pickupCoords) && (
            <Marker coordinate={pickupCoords} title="Pickup" pinColor="green" />
          )}
          {deliveryCoords && isValidCoord(deliveryCoords) && (
            <Marker coordinate={deliveryCoords} title="Delivery" pinColor="red" />
          )}
          {riderCoords && isValidCoord(riderCoords) && (
            <Marker coordinate={riderCoords} title="You" anchor={{ x: 0.5, y: 0.5 }}>
              <View style={styles.riderMarker}>
                <Text style={styles.riderMarkerEmoji}>🏍️</Text>
              </View>
            </Marker>
          )}
        </MapView>
        )}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          activeOpacity={0.8}
        >
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.sheetContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sheetInner}>
          <Text style={styles.customerName}>{order.customerName || '—'}</Text>
          <View style={styles.badgeWrap}>
            <StatusBadge status={order.status} size="normal" />
          </View>
          <View style={styles.addressBlock}>
            <Text style={styles.addressLabel}>📍 Pickup</Text>
            <Text style={styles.addressText}>{order.pickupAddress || '—'}</Text>
          </View>
          <View style={styles.addressBlock}>
            <Text style={styles.addressLabel}>🏁 Delivery</Text>
            <Text style={styles.addressText}>{order.deliveryAddress || '—'}</Text>
          </View>
          {distanceKm != null && (
            <View style={styles.distanceRow}>
              <Text style={styles.distanceLabel}>Distance</Text>
              <Text style={styles.distanceValue}>{distanceKm.toFixed(1)} km</Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.mapsButton}
            onPress={openMapsDirections}
            activeOpacity={0.8}
          >
            <Text style={styles.mapsButtonText}>Open in Maps</Text>
          </TouchableOpacity>
          {order.status === 'assigned' && (
            <TouchableOpacity
              style={[styles.actionButton, styles.actionPrimary, updating && styles.buttonDisabled]}
              onPress={handleStartDelivery}
              disabled={updating}
              activeOpacity={0.8}
            >
              {updating ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={styles.actionButtonText}>🚀 Start Delivery</Text>
              )}
            </TouchableOpacity>
          )}
          {order.status === 'in_progress' && (
            <TouchableOpacity
              style={[styles.actionButton, styles.actionSuccess, updating && styles.buttonDisabled]}
              onPress={handleMarkDelivered}
              disabled={updating}
              activeOpacity={0.8}
            >
              {updating ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={styles.actionButtonText}>✅ Mark as Delivered</Text>
              )}
            </TouchableOpacity>
          )}
          {order.status === 'delivered' && (
            <View style={[styles.actionButton, styles.actionDisabled]}>
              <Text style={styles.actionButtonTextDisabled}>Delivered ✓</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingText: {
    flex: 1,
    textAlign: 'center',
    marginTop: 48,
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  mapWrap: {
    height: '50%',
    width: '100%',
  },
  mapPlaceholder: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapPlaceholderText: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  backButton: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 52 : 40,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  backButtonText: {
    fontSize: 24,
    color: COLORS.textPrimary,
  },
  riderMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF',
    borderWidth: 3,
    borderColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  riderMarkerEmoji: {
    fontSize: 24,
  },
  sheet: {
    flex: 1,
    marginTop: -24,
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  sheetContent: {
    paddingBottom: 48,
  },
  sheetInner: {
    padding: 24,
  },
  customerName: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 12,
  },
  badgeWrap: {
    marginBottom: 16,
  },
  addressBlock: {
    marginBottom: 12,
  },
  addressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  addressText: {
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  distanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.background,
    borderRadius: 12,
  },
  distanceLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  distanceValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  mapsButton: {
    marginTop: 16,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: 'transparent',
  },
  mapsButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  actionButton: {
    marginTop: 20,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  actionPrimary: {
    backgroundColor: COLORS.primary,
  },
  actionSuccess: {
    backgroundColor: COLORS.success,
  },
  actionDisabled: {
    backgroundColor: COLORS.border,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
  actionButtonTextDisabled: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
});
