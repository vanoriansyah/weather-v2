/**
 * ============================================================================
 * ATMOSFERA V2 — LOGIKA UTAMA & NAVIGASI (js/main.js)
 * Mengatur:
 * - State terpusat aplikasi & navigasi antar tab (Beranda, Prakiraan, Favorit, Berita)
 * - Pencarian kota real-time dengan autocomplete (debounce) + GPS
 * - Animasi latar cuaca dinamis sesuai kode WMO & siang/malam
 * - Grafik suhu per jam 24 jam interaktif berbasis HTML5 Canvas (mouse & sentuh)
 * - Render seluruh tampilan dengan proteksi XSS (escapeHtml)
 * - Modal CRUD Favorit, konfirmasi hapus, dan Toast notifikasi (tanpa alert/confirm)
 * ============================================================================
 */
(function () {
  'use strict';

  const DB = window.AtmosferaDB;
  const API = window.AtmosferaAPI;
  const WEB = window.AtmosferaWeb;

  // Kota rekomendasi cepat saat terjadi error atau pencarian kosong
  const POPULAR_CITIES = [
    { name: 'Banjarbaru', admin1: 'Kalimantan Selatan', country: 'Indonesia', countryCode: 'ID', latitude: -3.442, longitude: 114.833, timezone: 'Asia/Makassar' },
    { name: 'Jakarta', admin1: 'DKI Jakarta', country: 'Indonesia', countryCode: 'ID', latitude: -6.2088, longitude: 106.8456, timezone: 'Asia/Jakarta' },
    { name: 'Surabaya', admin1: 'Jawa Timur', country: 'Indonesia', countryCode: 'ID', latitude: -7.2575, longitude: 112.7521, timezone: 'Asia/Jakarta' },
    { name: 'Denpasar', admin1: 'Bali', country: 'Indonesia', countryCode: 'ID', latitude: -8.6705, longitude: 115.2126, timezone: 'Asia/Makassar' },
    { name: 'Tokyo', admin1: 'Tokyo', country: 'Jepang', countryCode: 'JP', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo' },
    { name: 'London', admin1: 'England', country: 'Inggris', countryCode: 'GB', latitude: 51.5074, longitude: -0.1278, timezone: 'Europe/London' },
  ];

  // State global aplikasi
  const state = {
    activeTab: 'beranda',
    theme: DB.getTheme(),
    unit: DB.getUnit(),
    activeCity: DB.getLastCity(),
    weatherData: null,
    airQualityData: null,
    eventsData: [],
    newsData: [],
    webFeedLoaded: false,
    hourlyFilter: 'all',
    eventFilter: 'all',
    favoriteSort: 'newest',
    favoriteLiveTemps: {},
    suggestions: [],
    highlightedIndex: -1,
    chartPoints: [], // menyimpan koordinat titik pada canvas untuk tooltip interaktif
    modalOnConfirm: null,
  };

  let searchDebounceTimer = null;
  let lastQueryForRetry = null;

  /* ==================== HELPER DOM & KEAMANAN ==================== */
  const $ = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCitySubtitle(city) {
    const parts = [];
    if (city.admin1 && city.admin1.toLowerCase() !== city.name.toLowerCase()) parts.push(city.admin1);
    if (city.country) parts.push(city.country);
    return parts.join(', ') || `${Number(city.latitude).toFixed(2)}°, ${Number(city.longitude).toFixed(2)}°`;
  }

  function getAdviceIconSVG(type) {
    const icons = {
      shirt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>',
      umbrella: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12a10.06 10.06 0 0 0-20 0Z"/><path d="M12 12v8a2 2 0 0 0 4 0"/><path d="M12 2v1"/></svg>',
      sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2"/></svg>',
      car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9L18.4 10l-2-4.6C16 4.6 15.2 4 14.3 4H9.7c-.9 0-1.7.6-2.1 1.4L5.6 10l-2.1 1.1C2.7 11.3 2 12.1 2 13v3c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>',
      check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    };
    return icons[type] || icons.check;
  }

  /* ==================== TOAST & MODAL (Pengganti alert/confirm) ==================== */
  function showToast(message, type = 'info') {
    const container = $('toast-container');
    if (!container) return;

    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'opacity 0.25s, transform 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function openModal({ title, bodyHtml, confirmLabel = 'Simpan', confirmClass = 'btn-primary', onConfirm }) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = bodyHtml;

    const footer = $('modal-footer');
    footer.innerHTML = '';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-glass btn-sm';
    cancelBtn.textContent = 'Batal';
    cancelBtn.addEventListener('click', closeModal);

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = `btn ${confirmClass} btn-sm`;
    confirmBtn.textContent = confirmLabel;
    confirmBtn.addEventListener('click', () => {
      if (typeof onConfirm === 'function') {
        const shouldClose = onConfirm();
        if (shouldClose !== false) closeModal();
      } else {
        closeModal();
      }
    });

    footer.appendChild(cancelBtn);
    footer.appendChild(confirmBtn);
    $('app-modal-backdrop').classList.remove('hidden');
  }

  function closeModal() {
    $('app-modal-backdrop').classList.add('hidden');
    state.modalOnConfirm = null;
  }

  /* ==================== TEMA & SATUAN ==================== */
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    DB.setTheme(state.theme);

    const sunIcon = $('theme-icon-sun');
    const moonIcon = $('theme-icon-moon');
    if (state.theme === 'dark') {
      sunIcon.classList.add('hidden');
      moonIcon.classList.remove('hidden');
    } else {
      sunIcon.classList.remove('hidden');
      moonIcon.classList.add('hidden');
    }

    // Perbarui warna grafik agar kontras dengan tema aktif
    if (state.weatherData && state.activeTab === 'beranda') {
      drawHourlyChart();
    }
  }

  function applyUnit(unit) {
    state.unit = unit === 'F' ? 'F' : 'C';
    DB.setUnit(state.unit);
    $('unit-label').textContent = `°${state.unit}`;

    if (state.weatherData) {
      renderCurrentWeather();
      renderHourlyStrip();
      drawHourlyChart();
      renderDailyLists();
      renderHourlyTable();
    }
    renderFavoritesView();
  }

  /* ==================== ANIMASI CUACA DINAMIS ==================== */
  function renderWeatherFX(themeKey) {
    document.body.setAttribute('data-weather', themeKey);
    const layer = $('weather-fx-layer');
    if (!layer) return;

    layer.innerHTML = '';

    // Jangan buat partikel berat jika pengguna memilih reduced motion
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const isMobile = window.innerWidth < 640;

    if (themeKey === 'cerah') {
      layer.insertAdjacentHTML('beforeend', '<div class="fx-sun-rays"></div><div class="fx-sun"></div>');
      addClouds(layer, isMobile ? 2 : 3, false);
    } else if (themeKey === 'cerah-berawan') {
      layer.insertAdjacentHTML('beforeend', '<div class="fx-sun"></div>');
      addClouds(layer, isMobile ? 3 : 5, false);
    } else if (themeKey === 'mendung') {
      addClouds(layer, isMobile ? 4 : 6, true);
    } else if (themeKey === 'hujan') {
      addClouds(layer, isMobile ? 3 : 4, true);
      addRain(layer, isMobile ? 32 : 60, false);
    } else if (themeKey === 'badai') {
      addClouds(layer, isMobile ? 4 : 5, true);
      addRain(layer, isMobile ? 46 : 85, true);
      layer.insertAdjacentHTML('beforeend', '<div class="fx-lightning"></div>');
    } else if (themeKey === 'kabut') {
      for (let i = 0; i < 4; i += 1) {
        const fog = document.createElement('div');
        fog.className = 'fx-fog';
        fog.style.top = `${15 + i * 21}%`;
        fog.style.animationDuration = `${14 + i * 5}s`;
        fog.style.animationDelay = `-${i * 3}s`;
        layer.appendChild(fog);
      }
    } else if (themeKey === 'salju') {
      const count = isMobile ? 24 : 45;
      for (let i = 0; i < count; i += 1) {
        const flake = document.createElement('div');
        flake.className = 'fx-snowflake';
        const size = 3 + Math.random() * 6;
        flake.style.width = `${size}px`;
        flake.style.height = `${size}px`;
        flake.style.left = `${Math.random() * 100}%`;
        flake.style.animationDuration = `${6 + Math.random() * 8}s`;
        flake.style.animationDelay = `-${Math.random() * 10}s`;
        layer.appendChild(flake);
      }
    } else if (themeKey === 'malam') {
      layer.insertAdjacentHTML('beforeend', '<div class="fx-moon"></div>');
      const stars = isMobile ? 30 : 55;
      for (let i = 0; i < stars; i += 1) {
        const star = document.createElement('div');
        star.className = 'fx-star';
        const size = 1.5 + Math.random() * 2.5;
        star.style.width = `${size}px`;
        star.style.height = `${size}px`;
        star.style.left = `${Math.random() * 100}%`;
        star.style.top = `${Math.random() * 65}%`;
        star.style.animationDuration = `${2 + Math.random() * 3.5}s`;
        star.style.animationDelay = `-${Math.random() * 4}s`;
        layer.appendChild(star);
      }
    }
  }

  function addClouds(container, count, heavy) {
    for (let i = 0; i < count; i += 1) {
      const cloud = document.createElement('div');
      cloud.className = heavy ? 'fx-cloud heavy' : 'fx-cloud';
      cloud.style.width = `${180 + Math.random() * 220}px`;
      cloud.style.height = `${56 + Math.random() * 48}px`;
      cloud.style.top = `${6 + Math.random() * 42}%`;
      cloud.style.animationDuration = `${38 + Math.random() * 34}s`;
      cloud.style.animationDelay = `-${Math.random() * 50}s`;
      container.appendChild(cloud);
    }
  }

  function addRain(container, count, storm) {
    for (let i = 0; i < count; i += 1) {
      const drop = document.createElement('div');
      drop.className = 'fx-raindrop';
      drop.style.left = `${Math.random() * 115}%`;
      drop.style.height = `${storm ? 26 + Math.random() * 32 : 18 + Math.random() * 22}px`;
      drop.style.opacity = `${0.35 + Math.random() * 0.45}`;
      drop.style.animationDuration = `${storm ? 0.45 + Math.random() * 0.35 : 0.7 + Math.random() * 0.55}s`;
      drop.style.animationDelay = `-${Math.random() * 2}s`;
      container.appendChild(drop);
    }
  }

  /* ==================== NAVIGASI TAB ==================== */
  function switchTab(tabName) {
    state.activeTab = tabName;

    // Sinkronkan tombol nav desktop dan mobile
    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    // Tampilkan panel tab terpilih jika tidak sedang error/loading
    $('error-view').classList.add('hidden');
    $('skeleton-view').classList.add('hidden');

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    if (tabName === 'beranda' && state.weatherData) {
      // Beri 1 frame agar dimensi container terhitung sebelum menggambar canvas
      requestAnimationFrame(() => drawHourlyChart());
    } else if (tabName === 'favorit') {
      renderFavoritesView();
      renderHistoryView();
      refreshFavoriteLiveTemps();
    } else if (tabName === 'berita') {
      loadWebFeeds(false);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setLoadingState(loading) {
    if (loading) {
      $('skeleton-view').classList.remove('hidden');
      $('error-view').classList.add('hidden');
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    } else {
      $('skeleton-view').classList.add('hidden');
      const activePanel = $(`tab-${state.activeTab}`);
      if (activePanel) activePanel.classList.add('active');
    }
  }

  function showErrorState(title, message, retryFn) {
    lastQueryForRetry = retryFn || null;
    $('skeleton-view').classList.add('hidden');
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    $('error-title').textContent = title;
    $('error-message').textContent = message;
    $('error-view').classList.remove('hidden');

    const suggestWrap = $('error-suggestions');
    suggestWrap.innerHTML = POPULAR_CITIES.map(
      (city, idx) =>
        `<button type="button" class="quick-chip" data-pop-idx="${idx}">${escapeHtml(city.name)}</button>`
    ).join('');

    suggestWrap.querySelectorAll('[data-pop-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = POPULAR_CITIES[Number(btn.dataset.popIdx)];
        if (chosen) selectCity(chosen, true);
      });
    });
  }

  /* ==================== MEMUAT DATA CUACA ==================== */
  async function selectCity(city, saveHistory = true) {
    const normalized = DB.normalizeCity(city);
    if (!normalized) return;

    hideSuggestions();
    state.activeCity = normalized;
    DB.setLastCity(normalized);
    if (saveHistory) {
      DB.addToHistory(normalized);
    }

    renderQuickCitiesBar();
    updateFavoriteCounter();

    // Kembali ke tab beranda saat user memilih kota baru dari pencarian/favorit
    if (state.activeTab === 'favorit' && saveHistory) {
      state.activeTab = 'beranda';
      document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === 'beranda');
      });
    }

    setLoadingState(true);

    try {
      const weather = await API.getWeatherByCoords(normalized.latitude, normalized.longitude);
      state.weatherData = weather;
      state.webFeedLoaded = false; // AQI kota perlu disegarkan saat user buka tab Berita

      setLoadingState(false);

      const info = API.getWeatherInfo(weather.current.weatherCode, weather.current.isDay);
      renderWeatherFX(info.theme);

      renderCurrentWeather();
      renderHourlyStrip();
      requestAnimationFrame(() => drawHourlyChart());
      renderDailyLists();
      renderHourlyTable();
      renderSmartAdvice();

      $('forecast-city-label').textContent = normalized.name;
      $('aqi-city-label').textContent = normalized.name;
      $('footer-updated-at').textContent = `Terakhir diperbarui: ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} • Zona waktu: ${weather.meta.timezone}`;

      // Jika tab berita sedang terbuka, muat ulang AQI kota baru
      if (state.activeTab === 'berita') {
        loadWebFeeds(true);
      } else {
        // Prefetch AQI ringan secara paralel tanpa memblokir UI
        WEB.getAirQuality(normalized.latitude, normalized.longitude)
          .then((aqi) => {
            state.airQualityData = aqi;
          })
          .catch(() => {
            state.airQualityData = null;
          });
      }
    } catch (error) {
      console.error('[Atmosfera] Gagal memuat cuaca:', error);
      showErrorState(
        'Gagal memuat data cuaca',
        error.message || 'Terjadi masalah saat menghubungi Open-Meteo API.',
        () => selectCity(normalized, false)
      );
    }
  }

  /* ==================== RENDER: BERANDA CUACA ==================== */
  function renderCurrentWeather() {
    if (!state.weatherData) return;
    const { current, daily, meta } = state.weatherData;
    const today = daily[0] || {};
    const info = API.getWeatherInfo(current.weatherCode, current.isDay);

    $('hero-city-name').textContent = state.activeCity.name;

    let localTimeText = '';
    try {
      localTimeText = new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: meta.timezone === 'auto' ? undefined : meta.timezone,
      }).format(new Date());
    } catch {
      localTimeText = API.formatHourLabel(current.time);
    }

    $('hero-region-time').textContent = `${formatCitySubtitle(state.activeCity)} • ${localTimeText}`;
    $('hero-coords').textContent = `${Number(state.activeCity.latitude).toFixed(2)}°, ${Number(state.activeCity.longitude).toFixed(2)}°`;

    $('hero-temp').textContent = API.formatTemp(current.temperature, state.unit, false);
    $('hero-condition').textContent = info.label;
    $('hero-feels-like').textContent = `Terasa seperti ${API.formatTemp(current.feelsLike, state.unit, true)}`;
    $('hero-temp-max').textContent = `Maks ${API.formatTemp(today.tempMax, state.unit, false)}`;
    $('hero-temp-min').textContent = `Min ${API.formatTemp(today.tempMin, state.unit, false)}`;
    $('hero-rain-chance').textContent = `Peluang Hujan ${Math.round(today.rainProbMax || 0)}%`;
    $('hero-icon-wrap').innerHTML = API.createWeatherIconSVG(info.icon);

    // Status tombol favorit
    const saved = DB.isFavorite(state.activeCity.latitude, state.activeCity.longitude);
    const favBtn = $('fav-toggle-btn');
    favBtn.classList.toggle('is-saved', saved);
    favBtn.setAttribute('aria-pressed', String(saved));
    $('fav-toggle-label').textContent = saved ? 'Tersimpan' : 'Simpan';

    // Metrik grid
    $('metric-humidity').textContent = `${Math.round(current.humidity)}%`;
    $('metric-humidity-bar').style.width = `${Math.min(100, Math.max(0, current.humidity))}%`;
    $('metric-humidity-desc').textContent = API.getHumidityDesc(current.humidity);

    $('metric-wind').textContent = API.formatWind(current.windSpeed, state.unit);
    $('metric-wind-dir').textContent = `Arah: ${API.getCompassDirection(current.windDirection)} (${Math.round(current.windDirection)}°)`;
    $('metric-wind-gust').textContent = `Hembusan: ${API.formatWind(current.windGusts, state.unit)}`;

    const uvInfo = API.getUvInfo(current.uvIndex);
    $('metric-uv').textContent = `${current.uvIndex.toFixed(1)} · ${uvInfo.level}`;
    $('metric-uv-bar').style.left = `calc(${Math.min(96, Math.max(0, uvInfo.percent))}% - 3px)`;
    $('metric-uv-desc').textContent = uvInfo.desc;

    $('metric-pressure').textContent = `${Math.round(current.pressure)} hPa`;
    $('metric-cloud-cover').textContent = `Tutupan Awan: ${Math.round(current.cloudCover)}%`;
    $('metric-pressure-desc').textContent = API.getPressureDesc(current.pressure);

    $('metric-visibility').textContent = API.formatVisibility(current.visibility);
    $('metric-precip').textContent = `Curah Hujan: ${current.precipitation.toFixed(1)} mm`;
    $('metric-visibility-desc').textContent = API.getVisibilityDesc(current.visibility);

    $('metric-sunrise').textContent = API.formatTimeFromIso(today.sunrise);
    $('metric-sunset').textContent = API.formatTimeFromIso(today.sunset);
    $('metric-daylight').textContent = `Durasi siang: ${API.formatDaylightDuration(today.sunrise, today.sunset)}`;
  }

  function renderHourlyStrip() {
    if (!state.weatherDa
