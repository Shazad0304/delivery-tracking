import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS, STATUS_CONFIG } from '../config/constants';
import StatusBadge from './StatusBadge';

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

export default function OrderCard({ order, onPress }) {
  const statusConfig = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
  const riderInitials = order.riderName
    ? order.riderName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : '—';

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onPress(order)}
      style={styles.card}
    >
      <View style={[styles.leftBorder, { backgroundColor: statusConfig.color }]} />
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.customerName} numberOfLines={1}>
            {order.customerName || 'Unknown'}
          </Text>
          <StatusBadge status={order.status} size="small" />
        </View>
        <View style={styles.addressRow}>
          <Text style={styles.pin}>📍</Text>
          <Text style={styles.label}>Pickup:</Text>
          <Text style={styles.address} numberOfLines={1}>
            {order.pickupAddress || '—'}
          </Text>
        </View>
        <View style={styles.addressRow}>
          <Text style={styles.pin}>🏁</Text>
          <Text style={styles.label}>Delivery:</Text>
          <Text style={styles.address} numberOfLines={1}>
            {order.deliveryAddress || '—'}
          </Text>
        </View>
        <View style={styles.bottomRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{riderInitials}</Text>
          </View>
          <Text style={styles.riderName} numberOfLines={1}>
            {order.riderName || 'Unassigned'}
          </Text>
          <Text style={styles.date}>{formatDate(order.createdAt)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    flexDirection: 'row',
    overflow: 'hidden',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  leftBorder: {
    width: 4,
    borderRadius: 16,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  customerName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  pin: {
    fontSize: 12,
    marginRight: 6,
  },
  label: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginRight: 4,
  },
  address: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  riderName: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  date: {
    fontSize: 12,
    color: COLORS.textLight,
  },
});
