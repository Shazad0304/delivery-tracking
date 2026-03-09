import React, { useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import LoadingScreen from './LoadingScreen';

export default function AuthGate({ navigation }) {
  const { user, role, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigation.replace('Login');
      return;
    }
    if (role === 'admin') {
      navigation.replace('AdminDashboard');
      return;
    }
    if (role === 'rider') {
      navigation.replace('RiderDashboard');
      return;
    }
    navigation.replace('Login');
  }, [user, role, loading, navigation]);

  if (loading) {
    return <LoadingScreen message="Checking session..." />;
  }
  return null;
}
