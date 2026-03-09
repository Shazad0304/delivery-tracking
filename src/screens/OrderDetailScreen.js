import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  StatusBar,
  Platform,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { doc, onSnapshot } from 'firebase/firestore';
import { ref, onValue } from 'firebase/database';
import { db, rtdb } from '../config/firebase';
import { COLORS, STATUS_CONFIG } from '../config/constants';
import StatusBadge from '../components/StatusBadge';

function formatDate(ts) {
  if (!ts) return '—';
  const date = ts.toDate ? ts.toDate() : new Date(ts);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatRiderLastSeen(timestamp) {
  if (timestamp == null) return '—';
  const date = new Date(timestamp);
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hr ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function OrderDetailScreen({ route, navigation }) {
  const { orderId } = route.params || {};
  const [order, setOrder] = useState(null);
  const [pickupCoords, setPickupCoords] = useState(null);
  const [deliveryCoords, setDeliveryCoords] = useState(null);
  const [riderCoords, setRiderCoords] = useState(null);
  const [riderLocationTimestamp, setRiderLocationTimestamp] = useState(null);
  const [mapReady, setMapReady] = useState(false);
  const mapRef = useRef(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!orderId) return;
    const unsub = onSnapshot(doc(db, 'orders', orderId), (snap) => {
      if (snap.exists()) setOrder({ id: snap.id, ...snap.data() });
      else setOrder(null);
    }, (err) => setOrder(null));
    return () => unsub();
  }, [orderId]);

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
  }, [order?.pickupCoords, order?.deliveryCoords]);

  useEffect(() => {
    if (!order?.riderId) {
      setRiderCoords(null);
      setRiderLocationTimestamp(null);
      return;
    }
    const r = ref(rtdb, `riderLocations/${order.riderId}`);
    const unsub = onValue(r, (snap) => {
      const v = snap.val();
      if (v && typeof v.lat === 'number' && typeof v.lng === 'number') {
        setRiderCoords({ latitude: v.lat, longitude: v.lng });
        setRiderLocationTimestamp(v.timestamp != null ? v.timestamp : null);
      }
      // When rider closes app, we don't clear riderCoords — keep last known location for admin
    });
    return () => unsub();
  }, [order?.riderId]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.4, useNativeDriver: true, duration: 600 }),
        Animated.timing(pulseAnim, { toValue: 1, useNativeDriver: true, duration: 600 }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    const coords = [pickupCoords, deliveryCoords, riderCoords].filter(Boolean);
    if (coords.length === 0) return;
    const timer = setTimeout(() => {
      if (mapRef.current && coords.length > 0) {
        mapRef.current.fitToCoordinates(coords, {
          edgePadding: { top: 80, right: 50, bottom: 220, left: 50 },
          animated: true,
        });
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [pickupCoords, deliveryCoords, riderCoords, mapReady]);

  if (!order) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading order...</Text>
      </View>
    );
  }

  const shortId = order.id ? order.id.slice(-8).toUpperCase() : '—';
  const steps = [
    { key: 'assigned', label: 'Assigned' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'delivered', label: 'Delivered' },
  ];
  const currentStepIndex = steps.findIndex((s) => s.key === order.status);
  const riderInitials = order.riderName
    ? order.riderName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : '—';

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
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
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
          {pickupCoords && (
            <Marker
              coordinate={pickupCoords}
              title="Pickup"
              description={order.pickupAddress}
              pinColor="green"
            />
          )}
          {deliveryCoords && (
            <Marker
              coordinate={deliveryCoords}
              title="Delivery"
              description={order.deliveryAddress}
              pinColor="red"
            />
          )}
          {riderCoords && (
            <Marker
              coordinate={riderCoords}
              title="Rider"
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <Animated.View
                style={[
                  styles.riderMarker,
                  {
                    transform: [{ scale: pulseAnim }],
                  },
                ]}
              >
                <Text style={styles.riderMarkerEmoji}>🏍️</Text>
              </Animated.View>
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
          <Text style={styles.orderId}>Order #{shortId}</Text>
          <Text style={styles.createdAt}>{formatDate(order.createdAt)}</Text>
          <View style={styles.badgeWrap}>
            <StatusBadge status={order.status} size="normal" />
          </View>
          <View style={styles.timeline}>
            {steps.map((step, i) => {
              const done = currentStepIndex > i || (currentStepIndex === i && order.status === step.key);
              const current = currentStepIndex === i;
              return (
                <View key={step.key} style={styles.timelineRow}>
                  <View
                    style={[
                      styles.timelineDot,
                      done && styles.timelineDotDone,
                      current && styles.timelineDotCurrent,
                    ]}
                  />
                  {i < steps.length - 1 && <View style={[styles.timelineLine, done && styles.timelineLineDone]} />}
                  <Text style={[styles.timelineLabel, done && styles.timelineLabelDone]}>{step.label}</Text>
                </View>
              );
            })}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Customer</Text>
            <Text style={styles.cardValue}>{order.customerName || '—'}</Text>
            <Text style={styles.cardSub}>Pickup: {order.pickupAddress || '—'}</Text>
            <Text style={styles.cardSub}>Delivery: {order.deliveryAddress || '—'}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Rider</Text>
            <View style={styles.riderRow}>
              <View style={styles.riderAvatar}>
                <Text style={styles.riderAvatarText}>{riderInitials}</Text>
              </View>
              <Text style={styles.cardValue}>{order.riderName || '—'}</Text>
            </View>
            {riderCoords && riderLocationTimestamp != null && (
              <Text style={styles.riderLastSeen}>
                Last location: {formatRiderLastSeen(riderLocationTimestamp)}
              </Text>
            )}
          </View>
          {order.status === 'in_progress' && (
            <Text style={styles.onTheWay}>Rider is on the way</Text>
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
    height: '55%',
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
  orderId: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  createdAt: {
    fontSize: 12,
    color: COLORS.textLight,
    marginTop: 2,
    marginBottom: 12,
  },
  badgeWrap: {
    marginBottom: 24,
  },
  timeline: {
    marginBottom: 24,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.border,
    marginRight: 12,
  },
  timelineDotDone: {
    backgroundColor: COLORS.success,
  },
  timelineDotCurrent: {
    backgroundColor: COLORS.primary,
    opacity: 0.9,
  },
  timelineLine: {
    position: 'absolute',
    left: 5,
    top: 14,
    width: 2,
    height: 20,
    backgroundColor: COLORS.border,
  },
  timelineLineDone: {
    backgroundColor: COLORS.success,
  },
  timelineLabel: {
    fontSize: 14,
    color: COLORS.textLight,
    marginLeft: 24,
  },
  timelineLabelDone: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  card: {
    backgroundColor: COLORS.background,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  cardValue: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  cardSub: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  riderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  riderAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  riderAvatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  riderLastSeen: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  onTheWay: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
  },
});
