import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { collection, getDocs, query, where, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLORS } from '../config/constants';
import AddressAutocomplete from '../components/AddressAutocomplete';

export default function CreateOrderScreen({ navigation }) {
  const [customerName, setCustomerName] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState(null);
  const [deliveryCoords, setDeliveryCoords] = useState(null);
  const [riders, setRiders] = useState([]);
  const [selectedRider, setSelectedRider] = useState(null);
  const [loadingRiders, setLoadingRiders] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    async function fetchRiders() {
      try {
        const q = query(collection(db, 'users'), where('role', '==', 'rider'));
        const snap = await getDocs(q);
        const list = [];
        snap.forEach((doc) => list.push({ id: doc.id, ...doc.data() }));
        if (mounted) setRiders(list);
      } catch (err) {
        if (mounted) setRiders([]);
      } finally {
        if (mounted) setLoadingRiders(false);
      }
    }
    fetchRiders();
    return () => { mounted = false; };
  }, []);

  const validate = () => {
    if (!customerName.trim()) {
      setError('Customer name is required');
      return false;
    }
    if (!pickupAddress.trim()) {
      setError('Pickup address is required');
      return false;
    }
    if (!pickupCoords) {
      setError('Please select the pickup address from the suggestions');
      return false;
    }
    if (!deliveryAddress.trim()) {
      setError('Delivery address is required');
      return false;
    }
    if (!deliveryCoords) {
      setError('Please select the delivery address from the suggestions');
      return false;
    }
    if (!selectedRider) {
      setError('Please select a rider');
      return false;
    }
    setError('');
    return true;
  };

  const handleCreate = async () => {
    if (!validate()) return;
    setSubmitting(true);
    setError('');
    try {
      await addDoc(collection(db, 'orders'), {
        customerName: customerName.trim(),
        pickupAddress: pickupAddress.trim(),
        deliveryAddress: deliveryAddress.trim(),
        pickupCoords: { latitude: pickupCoords.latitude, longitude: pickupCoords.longitude },
        deliveryCoords: { latitude: deliveryCoords.latitude, longitude: deliveryCoords.longitude },
        status: 'assigned',
        riderId: selectedRider.id,
        riderName: selectedRider.name || selectedRider.email,
        createdAt: serverTimestamp(),
      });
      Alert.alert('Success', 'Order created successfully', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      setError(err.message || 'Failed to create order');
    } finally {
      setSubmitting(false);
    }
  };

  const getInitials = (r) => {
    if (r.name) {
      return r.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
    }
    return (r.email || 'R').slice(0, 2).toUpperCase();
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Customer Info</Text>
          <View style={styles.inputWrap}>
            <Text style={styles.inputIcon}>👤</Text>
            <TextInput
              style={styles.input}
              placeholder="Customer Name"
              placeholderTextColor={COLORS.textLight}
              value={customerName}
              onChangeText={(t) => { setCustomerName(t); setError(''); }}
            />
          </View>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pickup Details</Text>
          <AddressAutocomplete
            value={pickupAddress}
            onChangeText={(t) => { setPickupAddress(t); setPickupCoords(null); setError(''); }}
            onSelect={({ address, latitude, longitude }) => {
              setPickupAddress(address);
              setPickupCoords({ latitude, longitude });
              setError('');
            }}
            placeholder="Pickup Address"
            icon="📍"
            iconColor={COLORS.success}
          />
          <Text style={styles.helper}>Where to pick up the order from</Text>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Delivery Details</Text>
          <AddressAutocomplete
            value={deliveryAddress}
            onChangeText={(t) => { setDeliveryAddress(t); setDeliveryCoords(null); setError(''); }}
            onSelect={({ address, latitude, longitude }) => {
              setDeliveryAddress(address);
              setDeliveryCoords({ latitude, longitude });
              setError('');
            }}
            placeholder="Delivery Address"
            icon="🏁"
            iconColor={COLORS.danger}
          />
          <Text style={styles.helper}>Where to deliver the order</Text>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Assign Rider</Text>
          {loadingRiders ? (
            <View style={styles.skeletonWrap}>
              <View style={styles.skeletonCard} />
              <View style={styles.skeletonCard} />
              <View style={styles.skeletonCard} />
            </View>
          ) : riders.length === 0 ? (
            <Text style={styles.noRiders}>No riders available</Text>
          ) : (
            riders.map((rider) => {
              const selected = selectedRider && selectedRider.id === rider.id;
              return (
                <TouchableOpacity
                  key={rider.id}
                  style={[styles.riderCard, selected && styles.riderCardSelected]}
                  onPress={() => setSelectedRider(rider)}
                  activeOpacity={0.8}
                >
                  <View style={styles.riderAvatar}>
                    <Text style={styles.riderAvatarText}>{getInitials(rider)}</Text>
                  </View>
                  <View style={styles.riderInfo}>
                    <Text style={styles.riderName}>{rider.name || 'Rider'}</Text>
                    <Text style={styles.riderEmail} numberOfLines={1}>{rider.email}</Text>
                  </View>
                  {selected ? (
                    <Text style={styles.checkmark}>✓</Text>
                  ) : null}
                </TouchableOpacity>
              );
            })
          )}
        </View>
        {error ? (
          <View style={styles.errorPill}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
        <View style={styles.bottomPad} />
      </ScrollView>
      <View style={styles.stickyFooter}>
        <TouchableOpacity
          style={[styles.createButton, submitting && styles.buttonDisabled]}
          onPress={handleCreate}
          disabled={submitting}
          activeOpacity={0.8}
        >
          {submitting ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : (
            <Text style={styles.createButtonText}>Create Order</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 12,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  inputIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: COLORS.textPrimary,
    paddingVertical: 14,
  },
  helper: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 6,
    marginLeft: 4,
  },
  skeletonWrap: {
    gap: 12,
  },
  skeletonCard: {
    height: 72,
    backgroundColor: COLORS.border,
    borderRadius: 16,
    opacity: 0.5,
  },
  noRiders: {
    fontSize: 14,
    color: COLORS.textSecondary,
    paddingVertical: 16,
  },
  riderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  riderCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  riderAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  riderAvatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
  riderInfo: {
    flex: 1,
  },
  riderName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  riderEmail: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  checkmark: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.primary,
  },
  errorPill: {
    alignSelf: 'center',
    backgroundColor: COLORS.dangerLight,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 14,
    color: COLORS.danger,
    fontWeight: '600',
  },
  bottomPad: {
    height: 24,
  },
  stickyFooter: {
    padding: 16,
    paddingBottom: 24,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  createButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  createButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
});
