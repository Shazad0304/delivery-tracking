import React from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { COLORS } from './src/config/constants';
import AuthGate from './src/components/AuthGate';
import LoginScreen from './src/screens/LoginScreen';
import RiderSignupScreen from './src/screens/RiderSignupScreen';
import AdminDashboard from './src/screens/AdminDashboard';
import CreateOrderScreen from './src/screens/CreateOrderScreen';
import OrderDetailScreen from './src/screens/OrderDetailScreen';
import RiderDashboard from './src/screens/RiderDashboard';
import RiderOrderDetailScreen from './src/screens/RiderOrderDetailScreen';

const Stack = createStackNavigator();

function InitScreen({ navigation }) {
  return <AuthGate navigation={navigation} />;
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.primary },
            headerTintColor: '#FFF',
            headerTitleStyle: { fontWeight: '700', fontSize: 18 },
          }}
        >
          <Stack.Screen name="Init" component={InitScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="RiderSignup" component={RiderSignupScreen} options={{ headerShown: false }} />
          <Stack.Screen
            name="AdminDashboard"
            component={AdminDashboard}
            options={{ title: 'Admin Dashboard', headerLeft: null }}
          />
          <Stack.Screen
            name="CreateOrder"
            component={CreateOrderScreen}
            options={{ title: 'New Order' }}
          />
          <Stack.Screen
            name="OrderDetail"
            component={OrderDetailScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="RiderDashboard"
            component={RiderDashboard}
            options={{ title: 'Rider', headerLeft: null }}
          />
          <Stack.Screen
            name="RiderOrderDetail"
            component={RiderOrderDetailScreen}
            options={{ headerShown: false }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}
