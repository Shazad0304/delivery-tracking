import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  StatusBar,
  ScrollView,
} from 'react-native';
import { signOut } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { COLORS, ORDER_STATUS } from '../config/constants';
import { useAuth } from '../hooks/useAuth';
import OrderCard from '../components/OrderCard';
import EmptyState from '../components/EmptyState';

export default function AdminDashboard({ navigation }) {
  const { userData } = useAuth();
  const [orders, setOrders] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState('all');
  const [stats, setStats] = useState({ total: 0, inProgress: 0, delivered: 0 });

  const refresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  }, []);

  useEffect(() => {
    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach((doc) => list.push({ id: doc.id, ...doc.data() }));
      setOrders(list);
      const total = list.length;
      const inProgress = list.filter((o) => o.status === ORDER_STATUS.IN_PROGRESS).length;
      const delivered = list.filter((o) => o.status === ORDER_STATUS.DELIVERED).length;
      setStats({ total, inProgress, delivered });
    }, (err) => {
      setOrders([]);
    });
    return () => unsub();
  }, []);

  const filteredOrders = orders.filter((o) => {
    const matchSearch = !search.trim() ||
      (o.customerName && o.customerName.toLowerCase().includes(search.toLowerCase()));
    const matchTab =
      filterTab === 'all' ||
      (filterTab === ORDER_STATUS.PENDING && o.status === ORDER_STATUS.PENDING) ||
      (filterTab === ORDER_STATUS.ASSIGNED && o.status === ORDER_STATUS.ASSIGNED) ||
      (filterTab === ORDER_STATUS.IN_PROGRESS && o.status === ORDER_STATUS.IN_PROGRESS) ||
      (filterTab === ORDER_STATUS.DELIVERED && o.status === ORDER_STATUS.DELIVERED);
    return matchSearch && matchTab;
  });

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigation.replace('Login');
    } catch (err) {
      // ignore
    }
  };

  const tabs = [
    { key: 'all', label: 'All' },
    { key: ORDER_STATUS.PENDING, label: 'Pending' },
    { key: ORDER_STATUS.ASSIGNED, label: 'Assigned' },
    { key: ORDER_STATUS.IN_PROGRESS, label: 'In Progress' },
    { key: ORDER_STATUS.DELIVERED, label: 'Delivered' },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>Admin Dashboard</Text>
          <TouchableOpacity onPress={handleSignOut} style={styles.avatar} activeOpacity={0.8}>
            <Text style={styles.avatarText}>A</Text>
          </TouchableOpacity>
        </View>
      </View>
      <FlatList
        style={styles.content}
        data={filteredOrders}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View>
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{stats.total}</Text>
                <Text style={styles.statLabel}>Total Orders</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{stats.inProgress}</Text>
                <Text style={styles.statLabel}>In Progress</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{stats.delivered}</Text>
                <Text style={styles.statLabel}>Delivered</Text>
              </View>
            </View>
            <View style={styles.searchWrap}>
              <Text style={styles.searchIcon}>🔍</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Search by customer name..."
                placeholderTextColor={COLORS.textLight}
                value={search}
                onChangeText={setSearch}
              />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabsContent}
              style={styles.tabsScroll}
            >
              {tabs.map((tab) => (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tab, filterTab === tab.key && styles.tabActive]}
                  onPress={() => setFilterTab(tab.key)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tabText, filterTab === tab.key && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="📦"
            title="No orders found"
            subtitle={search || filterTab !== 'all' ? 'Try changing search or filter' : 'Create your first order'}
          />
        }
        renderItem={({ item }) => (
          <OrderCard
            order={item}
            onPress={(o) => navigation.navigate('OrderDetail', { orderId: o.id })}
          />
        )}
        contentContainerStyle={filteredOrders.length === 0 ? styles.listContentEmpty : styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[COLORS.primary]} />
        }
      />
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateOrder')}
        activeOpacity={0.9}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>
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
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFF',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: COLORS.textPrimary,
    paddingVertical: 12,
  },
  tabsScroll: {
    marginTop: 16,
    maxHeight: 44,
  },
  tabsContent: {
    paddingHorizontal: 16,
    gap: 8,
    paddingBottom: 8,
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    marginRight: 8,
  },
  tabActive: {
    backgroundColor: COLORS.primary,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: '#FFF',
  },
  listContent: {
    paddingTop: 12,
    paddingBottom: 100,
  },
  listContentEmpty: {
    flexGrow: 1,
    paddingBottom: 100,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  fabText: {
    fontSize: 28,
    fontWeight: '300',
    color: '#FFF',
    lineHeight: 32,
  },
});
