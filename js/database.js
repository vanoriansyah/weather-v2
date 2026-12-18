/**
 * ============================================================================
 * ATMOSFERA V2 — DATABASE LAYER (js/database.js)
 * Mengelola penyimpanan lokal berbasis localStorage dengan operasi CRUD lengkap:
 * - Kota Favorit (Create, Read, Update catatan/tag, Delete)
 * - Riwayat Pencarian (otomatis deduplikasi & batas 15 item terbaru)
 * - Pengaturan Aplikasi (tema gelap/terang, satuan °C/°F, kota terakhir)
 * Diekspor ke namespace global: window.AtmosferaDB
 * ============================================================================
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    FAVORITES: 'atmosfera_v2_favorites',
    HISTORY: 'atmosfera_v2_history',
    SETTINGS: 'atmosfera_v2_settings',
  };

  const MAX_HISTORY_ITEMS = 15;

  // Kota awal default apabila pengguna baru pertama kali membuka Atmosfera V2
  const DEFAULT_CITY = {
    id: '-3.44,114.83',
    name: 'Banjarbaru',
    admin1: 'Kalimantan Selatan',
    country: 'Indonesia',
    countryCode: 'ID',
    latitude: -3.442,
    longitude: 114.833,
    timezone: 'Asia/Makassar',
  };

  const DEFAULT_SETTINGS = {
    theme: null, // null = ikuti preferensi sistem perangkat
    unit: 'C',   // 'C' (Celsius) atau 'F' (Fahrenheit)
    lastCity: DEFAULT_CITY,
  };

  /**
   * Membuat ID kota unik berdasarkan koordinat yang dibulatkan 2 desimal
   * agar pencarian yang sama tidak terduplikasi.
   */
  function buildCityId(latitude, longitude) {
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      return `city_${Date.now()}`;
    }
    return `${lat.toFixed(2)},${lon.toFixed(2)}`;
  }

  /**
   * Membaca JSON dari localStorage secara aman dengan fallback default.
   */
  function safeRead(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (error) {
      console.warn(`[AtmosferaDB] Gagal membaca key "${key}":`, error);
      return fallback;
    }
  }

  /**
   * Menyimpan JSON ke localStorage secara aman (menangani quota penuh / mode privat).
   */
  function safeWrite(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.warn(`[AtmosferaDB] Gagal menyimpan key "${key}":`, error);
      return false;
    }
  }

  /**
   * Menormalisasi struktur objek kota agar konsisten di seluruh aplikasi.
   */
  function normalizeCity(city) {
    if (!city || typeof city !== 'object') return null;
    const latitude = Number(city.latitude);
    const longitude = Number(city.longitude);
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) return null;

    return {
      id: city.id || buildCityId(latitude, longitude),
      name: String(city.name || 'Kota Tanpa Nama').trim(),
      admin1: String(city.admin1 || '').trim(),
      country: String(city.country || '').trim(),
      countryCode: String(city.countryCode || city.country_code || '').toUpperCase(),
      latitude,
      longitude,
      timezone: String(city.timezone || 'auto'),
    };
  }

  /* ==================== CRUD: KOTA FAVORIT ==================== */

  /** READ: Mengambil seluruh daftar kota favorit. */
  function getFavorites() {
    const data = safeRead(STORAGE_KEYS.FAVORITES, []);
    return Array.isArray(data) ? data : [];
  }

  /** READ: Mencari satu kota favorit berdasarkan ID. */
  function getFavoriteById(id) {
    return getFavorites().find((item) => item.id === id) || null;
  }

  /** CHECK: Mengecek apakah koordinat tertentu sudah tersimpan sebagai favorit. */
  function isFavorite(latitude, longitude) {
    const id = buildCityId(latitude, longitude);
    return getFavorites().some((item) => item.id === id);
  }

  /**
   * CREATE: Menambahkan kota ke daftar favorit.
   * Mengembalikan objek { success, item, reason }.
   */
  function addFavorite(city, note = '', tag = 'Umum') {
    const normalized = normalizeCity(city);
    if (!normalized) {
      return { success: false, item: null, reason: 'Data kota tidak valid.' };
    }

    const favorites = getFavorites();
    const existing = favorites.find((item) => item.id === normalized.id);
    if (existing) {
      return { success: false, item: existing, reason: 'Kota sudah ada di favorit.' };
    }

    const now = new Date().toISOString();
    const newItem = {
      ...normalized,
      note: String(note || '').trim().slice(0, 120),
      tag: String(tag || 'Umum').trim(),
      addedAt: now,
      updatedAt: now,
    };

    favorites.unshift(newItem);
    const saved = safeWrite(STORAGE_KEYS.FAVORITES, favorites);
    return {
      success: saved,
      item: saved ? newItem : null,
      reason: saved ? '' : 'Penyimpanan browser penuh atau diblokir.',
    };
  }

  /**
   * UPDATE: Memperbarui catatan (note) atau label kategori (tag) kota favorit.
   */
  function updateFavorite(id, updates = {}) {
    const favorites = getFavorites();
    const idx = favorites.findIndex((item) => item.id === id);
    if (idx === -1) {
      return { success: false, item: null, reason: 'Kota favorit tidak ditemukan.' };
    }

    const updatedItem = {
      ...favorites[idx],
      note: updates.note !== undefined ? String(updates.note).trim().slice(0, 120) : favorites[idx].note,
      tag: updates.tag !== undefined ? String(updates.tag).trim() : favorites[idx].tag,
      updatedAt: new Date().toISOString(),
    };

    favorites[idx] = updatedItem;
    const saved = safeWrite(STORAGE_KEYS.FAVORITES, favorites);
    return { success: saved, item: saved ? updatedItem : null };
  }

  /**
   * DELETE: Menghapus kota dari daftar favorit berdasarkan ID.
   */
  function removeFavorite(id) {
    const favorites = getFavorites();
    const filtered = favorites.filter((item) => item.id !== id);
    if (filtered.length === favorites.length) {
      return false;
    }
    return safeWrite(STORAGE_KEYS.FAVORITES, filtered);
  }

  /**
   * TOGGLE: Tambah jika belum ada, hapus jika sudah ada.
   * Mengembalikan { action: 'added' | 'removed' | 'error', item }.
   */
  function toggleFavorite(city) {
    const normalized = normalizeCity(city);
    if (!normalized) return { action: 'error', item: null };

    if (isFavorite(normalized.latitude, normalized.longitude)) {
      removeFavorite(normalized.id);
      return { action: 'removed', item: normalized };
    }

    const res = addFavorite(normalized);
    return { action: res.success ? 'added' : 'error', item: res.item };
  }

  /* ==================== CRUD: RIWAYAT PENCARIAN ==================== */

  /** READ: Mengambil seluruh riwayat pencarian. */
  function getHistory() {
    const data = safeRead(STORAGE_KEYS.HISTORY, []);
    return Array.isArray(data) ? data : [];
  }

  /**
   * CREATE/UPDATE: Mencatat kota ke riwayat pencarian.
   * Jika sudah pernah dicari, pindahkan ke urutan teratas & tambah hitungan count.
   */
  function addToHistory(city) {
    const normalized = normalizeCity(city);
    if (!normalized) return false;

    const history = getHistory();
    const existingIndex = history.findIndex((item) => item.id === normalized.id);
    const previousCount = existingIndex !== -1 ? Number(history[existingIndex].count || 1) : 0;

    if (existingIndex !== -1) {
      history.splice(existingIndex, 1);
    }

    history.unshift({
      ...normalized,
      searchedAt: new Date().toISOString(),
      count: previousCount + 1,
    });

    return safeWrite(STORAGE_KEYS.HISTORY, history.slice(0, MAX_HISTORY_ITEMS));
  }

  /** DELETE: Menghapus satu item dari riwayat pencarian. */
  function removeHistoryItem(id) {
    const history = getHistory();
    const filtered = history.filter((item) => item.id !== id);
    return safeWrite(STORAGE_KEYS.HISTORY, filtered);
  }

  /** DELETE ALL: Mengosongkan seluruh riwayat pencarian. */
  function clearHistory() {
    return safeWrite(STORAGE_KEYS.HISTORY, []);
  }

  /* ==================== PENGATURAN APLIKASI ==================== */

  function getSettings() {
    const stored = safeRead(STORAGE_KEYS.SETTINGS, {});
    return {
      ...DEFAULT_SETTINGS,
      ...(stored && typeof stored === 'object' ? stored : {}),
    };
  }

  function saveSettings(partial) {
    const merged = { ...getSettings(), ...partial };
    safeWrite(STORAGE_KEYS.SETTINGS, merged);
    return merged;
  }

  function getTheme() {
    const settings = getSettings();
    if (settings.theme === 'dark' || settings.theme === 'light') {
      return settings.theme;
    }
    const prefersDark =
      global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }

  function setTheme(theme) {
    const valid = theme === 'dark' ? 'dark' : 'light';
    saveSettings({ theme: valid });
    return valid;
  }

  function getUnit() {
    const unit = getSettings().unit;
    return unit === 'F' ? 'F' : 'C';
  }

  function setUnit(unit) {
    const valid = unit === 'F' ? 'F' : 'C';
    saveSettings({ unit: valid });
    return valid;
  }

  function getLastCity() {
    const city = normalizeCity(getSettings().lastCity);
    return city || DEFAULT_CITY;
  }

  function setLastCity(city) {
    const normalized = normalizeCity(city);
    if (!normalized) return;
    saveSettings({ lastCity: normalized });
  }

  // Ekspor API publik modul database
  global.AtmosferaDB = {
    DEFAULT_CITY,
    buildCityId,
    normalizeCity,
    // Favorit
    getFavorites,
    getFavoriteById,
    isFavorite,
    addFavorite,
    updateFavorite,
    removeFavorite,
    toggleFavorite,
    // Riwayat
    getHistory,
    addToHistory,
    removeHistoryItem,
    clearHistory,
    // Pengaturan
    getSettings,
    saveSettings,
    getTheme,
    setTheme,
    getUnit,
    setUnit,
    getLastCity,
    setLastCity,
  };
})(window);
