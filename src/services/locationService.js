import BackgroundService from 'react-native-background-actions';
import Geolocation from 'react-native-geolocation-service';
import { ref as dbRef, set } from 'firebase/database';
import { rtdb } from '../config/firebase';

// Runs inside the Android Foreground Service — keeps running when app is backgrounded
const locationTask = async (taskData) => {
  const { uid } = taskData;

  await new Promise(() => {
    Geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        set(dbRef(rtdb, `riderLocations/${uid}`), {
          lat: latitude,
          lng: longitude,
          timestamp: Date.now(),
        }).catch(() => {});
      },
      () => {},
      {
        enableHighAccuracy: true,
        distanceFilter: 10,
        interval: 10000,
        fastestInterval: 5000,
      }
    );
    // Promise intentionally never resolves — service runs until stopLocationService() is called
  });
};

const serviceOptions = {
  taskName: 'DeliveryTracking',
  taskTitle: 'Delivery Tracking Active',
  taskDesc: 'Your location is being shared for delivery tracking.',
  taskIcon: {
    name: 'ic_launcher',
    type: 'mipmap',
  },
  color: '#4F46E5',
};

export const startLocationService = async (uid) => {
  if (BackgroundService.isRunning()) return;
  await BackgroundService.start(locationTask, {
    ...serviceOptions,
    parameters: { uid },
  });
};

export const stopLocationService = async () => {
  if (!BackgroundService.isRunning()) return;
  await BackgroundService.stop();
};
