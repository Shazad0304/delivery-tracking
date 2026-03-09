import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Keyboard,
} from 'react-native';
import { COLORS, GOOGLE_MAPS_API_KEY } from '../config/constants';

const DEBOUNCE_MS = 400;
const MIN_INPUT_LENGTH = 3;

async function fetchPlacesSuggestions(input) {
  if (!input || input.trim().length < MIN_INPUT_LENGTH) return [];
  try {
    const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input.trim())}&key=${GOOGLE_MAPS_API_KEY}&types=address`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.predictions && Array.isArray(data.predictions)) {
      return data.predictions.map((p) => ({
        id: p.place_id,
        description: p.description,
        place_id: p.place_id,
      }));
    }
  } catch (e) {
    // ignore
  }
  return [];
}

async function fetchPlaceDetails(placeId) {
  try {
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&key=${GOOGLE_MAPS_API_KEY}&fields=geometry,formatted_address`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.result && data.result.geometry && data.result.geometry.location) {
      const { lat, lng } = data.result.geometry.location;
      const address = data.result.formatted_address || '';
      return { latitude: lat, longitude: lng, address };
    }
  } catch (e) {
    // ignore
  }
  return null;
}

export default function AddressAutocomplete({
  value,
  onChangeText,
  onSelect,
  placeholder,
  icon = '📍',
  iconColor = COLORS.textPrimary,
  style,
  inputWrapStyle,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [showList, setShowList] = useState(false);
  const debounceRef = useRef(null);

  const runSearch = useCallback(async (text) => {
    if (text.trim().length < MIN_INPUT_LENGTH) {
      setSuggestions([]);
      setShowList(false);
      return;
    }
    setLoading(true);
    const list = await fetchPlacesSuggestions(text);
    setSuggestions(list);
    setShowList(list.length > 0);
    setLoading(false);
  }, []);

  const handleChangeText = useCallback(
    (text) => {
      onChangeText(text);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (text.trim().length < MIN_INPUT_LENGTH) {
        setSuggestions([]);
        setShowList(false);
        return;
      }
      debounceRef.current = setTimeout(() => runSearch(text), DEBOUNCE_MS);
    },
    [onChangeText, runSearch]
  );

  const handleSelect = useCallback(
    async (item) => {
      onChangeText(item.description);
      setSuggestions([]);
      setShowList(false);
      Keyboard.dismiss();
      if (onSelect && item.place_id) {
        setSelecting(true);
        const details = await fetchPlaceDetails(item.place_id);
        if (details) {
          onSelect({
            address: details.address || item.description,
            latitude: details.latitude,
            longitude: details.longitude,
          });
        }
        setSelecting(false);
      }
    },
    [onChangeText, onSelect]
  );

  return (
    <View style={[styles.wrap, style]}>
      <View style={[styles.inputWrap, inputWrapStyle]}>
        <Text style={[styles.inputIcon, { color: iconColor }]}>{icon}</Text>
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textLight}
          value={value}
          onChangeText={handleChangeText}
          onFocus={() => value.trim().length >= MIN_INPUT_LENGTH && suggestions.length > 0 && setShowList(true)}
          onBlur={() => setTimeout(() => setShowList(false), 200)}
        />
        {loading || selecting ? <ActivityIndicator size="small" color={COLORS.primary} style={styles.loader} /> : null}
      </View>
      {showList && suggestions.length > 0 ? (
        <View style={styles.listWrap}>
          <FlatList
            data={suggestions}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.listItem}
                onPress={() => handleSelect(item)}
                activeOpacity={0.7}
              >
                <Text style={styles.listItemText} numberOfLines={2}>{item.description}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    zIndex: 1,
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
  loader: {
    marginLeft: 8,
  },
  listWrap: {
    position: 'absolute',
    top: 52,
    left: 0,
    right: 0,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    maxHeight: 200,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  list: {
    maxHeight: 200,
  },
  listItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  listItemText: {
    fontSize: 14,
    color: COLORS.textPrimary,
  },
});
