import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  ScrollView,
  Linking,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { signOut } from 'firebase/auth';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import { COLORS, ORDER_STATUS } from '../config/constants';
import OrderCard from '../components/OrderCard';
import EmptyState from '../components/EmptyState';
import { startLocationService, stopLocationService } from '../services/locationService';

export default function RiderDashboard({ navigation }) {
  const { user, userData } = useAuth();
  const [orders, setOrders] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filterTab, setFilterTab] = useState('active');
  const [locationStatus, setLocationStatus] = useState('starting');

  const riderName = userData?.name || userData?.email || 'Rider';

  const refresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  };

  // Orders subscription
  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'orders'),
      where('riderId', '==', user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach((doc) => list.push({ id: doc.id, ...doc.data() }));
      setOrders(list);
    }, () => setOrders([]));
    return () => unsub();
  }, [user?.uid]);

  // Start the Android Foreground Service for location tracking.
  // This keeps GPS updates flowing even when the rider switches to another app.
  useEffect(() => {
    if (!user?.uid) return;
    const uid = user.uid;

    const startTracking = async () => {
      try {
        // Step 1: Request foreground location permission
        const fine = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Location Permission',
            message: 'Your location is shared with admins to track your deliveries.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Deny',
            buttonPositive: 'Allow',
          }
        );
        if (fine !== PermissionsAndroid.RESULTS.GRANTED) {
          setLocationStatus('denied');
          return;
        }

        // Step 2: Request background location for Android 10+ (API 29+)
        // Required to keep receiving GPS updates when rider switches to another app
        if (Platform.Version >= 29) {
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
            {
              title: 'Background Location',
              message:
                'Allow location in the background so your delivery location stays updated when you switch apps.',
              buttonNeutral: 'Ask Me Later',
              buttonNegative: 'Deny',
              buttonPositive: 'Allow all the time',
            }
          );
          // We proceed regardless — foreground tracking still works without it
        }
      } catch {
        setLocationStatus('denied');
        return;
      }

      // Step 3: Start the Foreground Service — handles both foreground and background
      try {
        await startLocationService(uid);
        setLocationStatus('active');
      } catch {
        setLocationStatus('error');
      }
    };

    startTracking();

    return () => {
      stopLocationService().catch(() => {});
    };
  }, [user?.uid]);

  const handleSignOut = async () => {
    try {
      await stopLocationService().catch(() => {});
      await signOut(auth);
      navigation.replace('Login');
    } catch (err) {}
  };

  const activeOrders = orders.filter(
    (o) => o.status === ORDER_STATUS.ASSIGNED || o.status === ORDER_STATUS.IN_PROGRESS
  );
  const deliveredOrders = orders.filter((o) => o.status === ORDER_STATUS.DELIVERED);
  const displayedOrders = filterTab === 'active' ? activeOrders : deliveredOrders;

  const openMaps = (address) => {
    const url = Platform.select({
      ios: `maps:0,0?q=${encodeURIComponent(address)}`,
      android: `geo:0,0?q=${encodeURIComponent(address)}`,
    });
    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`);
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>Hey, {riderName} 👋</Text>
            <Text style={styles.subtitle}>Ready to deliver?</Text>
          </View>
          <TouchableOpacity onPress={handleSignOut} style={styles.avatar} activeOpacity={0.8}>
            <Text style={styles.avatarText}>
              {(riderName || 'R').slice(0, 2).toUpperCase().replace(/\s/g, '') || 'R'}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.statusPill}>
          <View style={[styles.statusDot, locationStatus === 'active' ? styles.statusDotOn : styles.statusDotOff]} />
          <Text style={styles.statusText}>
            {locationStatus === 'active'
              ? 'Location Sharing Active'
              : locationStatus === 'denied'
              ? 'Location Permission Denied'
              : locationStatus === 'error'
              ? 'GPS Unavailable'
              : 'Starting Location...'}
          </Text>
        </View>
      </View>
      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[COLORS.primary]} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{activeOrders.length}</Text>
            <Text style={styles.statLabel}>Active Orders</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{deliveredOrders.length}</Text>
            <Text style={styles.statLabel}>Delivered Today</Text>
          </View>
        </View>
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tab, filterTab === 'active' && styles.tabActive]}
            onPress={() => setFilterTab('active')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, filterTab === 'active' && styles.tabTextActive]}>Active</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, filterTab === 'delivered' && styles.tabActive]}
            onPress={() => setFilterTab('delivered')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, filterTab === 'delivered' && styles.tabTextActive]}>Delivered</Text>
          </TouchableOpacity>
        </View>
        {displayedOrders.length === 0 ? (
          <EmptyState
            icon={filterTab === 'active' ? '📋' : '✅'}
            title={filterTab === 'active' ? 'No active orders' : 'No delivered orders yet'}
            subtitle={filterTab === 'active' ? 'Assigned orders will appear here' : 'Completed deliveries show here'}
          />
        ) : (
          <View style={styles.listWrap}>
            {displayedOrders.map((order) => (
              <View key={order.id}>
                <OrderCard
                  order={order}
                  onPress={(o) => navigation.navigate('RiderOrderDetail', { orderId: o.id })}
                />
                {filterTab === 'active' && order.deliveryAddress && (
                  <TouchableOpacity
                    style={styles.navButton}
                    onPress={() => openMaps(order.deliveryAddress)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.navButtonText}>Navigate</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingTop: 48,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFF',
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 2,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 12,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusDotOn: {
    backgroundColor: COLORS.success,
  },
  statusDotOff: {
    backgroundColor: COLORS.danger,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFF',
  },
  content: {
    flex: 1,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: 16,
    gap: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tabActive: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.primary,
  },
  listWrap: {
    paddingTop: 12,
    paddingBottom: 24,
  },
  navButton: {
    marginHorizontal: 16,
    marginBottom: 12,
    marginTop: -4,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  navButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
