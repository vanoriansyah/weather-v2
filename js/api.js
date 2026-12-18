/**
 * ============================================================================
 * ATMOSFERA V2 — API CUACA (js/api.js)
 * Mengambil data dari Open-Meteo API (gratis & tanpa API key):
 * 1. Geocoding API: pencarian kota di seluruh dunia
 * 2. Forecast API: cuaca saat ini, per jam 24 jam, dan prakiraan 7 hari
 * 3. Batch Forecast: suhu langsung untuk daftar Kota Favorit dalam 1 request
 * 4. Reverse Geocoding: nama kota dari koordinat GPS (BigDataCloud)
 * 5. Kamus kode cuaca WMO, konversi satuan, dan generator ikon SVG
 * Diekspor ke namespace global: window.AtmosferaAPI
 * ============================================================================
 */
(function (global) {
  'use strict';

  const ENDPOINTS = {
    GEOCODING: 'https://geocoding-api.open-meteo.com/v1/search',
    FORECAST: 'https://api.open-meteo.com/v1/forecast',
    REVERSE_GEO: 'https://api.bigdatacloud.net/data/reverse-geocode-client',
  };

  /**
   * Wrapper fetch dengan timeout menggunakan AbortController agar tidak menggantung.
   */
  async function fetchJson(url, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} — Gagal menghubungi server cuaca.`);
      }
      return await response.json();
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('Permintaan waktu habis (timeout). Periksa koneksi internet Anda.');
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Kamus lengkap kode cuaca WMO (World Meteorological Organization).
   * Menghubungkan kode numerik ke label Bahasa Indonesia, tema animasi, & ikon.
   */
  const WMO_MAP = {
    0: { label: 'Cerah', theme: 'cerah', icon: 'sun' },
    1: { label: 'Cerah Berawan', theme: 'cerah-berawan', icon: 'partly-cloudy' },
    2: { label: 'Berawan Sebagian', theme: 'cerah-berawan', icon: 'partly-cloudy' },
    3: { label: 'Mendung', theme: 'mendung', icon: 'cloud' },
    45: { label: 'Berkabut', theme: 'kabut', icon: 'fog' },
    48: { label: 'Kabut Tebal', theme: 'kabut', icon: 'fog' },
    51: { label: 'Gerimis Ringan', theme: 'hujan', icon: 'drizzle' },
    53: { label: 'Gerimis Sedang', theme: 'hujan', icon: 'drizzle' },
    55: { label: 'Gerimis Lebat', theme: 'hujan', icon: 'rain' },
    56: { label: 'Gerimis Beku Ringan', theme: 'hujan', icon: 'drizzle' },
    57: { label: 'Gerimis Beku Lebat', theme: 'hujan', icon: 'rain' },
    61: { label: 'Hujan Ringan', theme: 'hujan', icon: 'rain' },
    63: { label: 'Hujan Sedang', theme: 'hujan', icon: 'rain' },
    65: { label: 'Hujan Lebat', theme: 'hujan', icon: 'heavy-rain' },
    66: { label: 'Hujan Beku Ringan', theme: 'hujan', icon: 'rain' },
    67: { label: 'Hujan Beku Lebat', theme: 'hujan', icon: 'heavy-rain' },
    71: { label: 'Salju Ringan', theme: 'salju', icon: 'snow' },
    73: { label: 'Salju Sedang', theme: 'salju', icon: 'snow' },
    75: { label: 'Salju Lebat', theme: 'salju', icon: 'snow' },
    77: { label: 'Butiran Salju', theme: 'salju', icon: 'snow' },
    80: { label: 'Hujan Lokal Ringan', theme: 'hujan', icon: 'drizzle' },
    81: { label: 'Hujan Lokal Sedang', theme: 'hujan', icon: 'rain' },
    82: { label: 'Hujan Deras Lokal', theme: 'badai', icon: 'heavy-rain' },
    85: { label: 'Hujan Salju Ringan', theme: 'salju', icon: 'snow' },
    86: { label: 'Hujan Salju Lebat', theme: 'salju', icon: 'snow' },
    95: { label: 'Badai Petir', theme: 'badai', icon: 'storm' },
    96: { label: 'Badai Petir & Es Ringan', theme: 'badai', icon: 'storm' },
    99: { label: 'Badai Petir & Es Lebat', theme: 'badai', icon: 'storm' },
  };

  /**
   * Mendapatkan metadata cuaca berdasarkan kode WMO dan status siang/malam.
   */
  function getWeatherInfo(code, isDay = 1) {
    const base = WMO_MAP[Number(code)] || { label: 'Tidak Diketahui', theme: 'mendung', icon: 'cloud' };
    const daytime = Number(isDay) === 1;

    let theme = base.theme;
    let icon = base.icon;

    if (!daytime) {
      if (base.icon === 'sun') {
        theme = 'malam';
        icon = 'moon';
      } else if (base.icon === 'partly-cloudy') {
        theme = 'malam';
        icon = 'partly-cloudy-night';
      }
    }

    return {
      code: Number(code),
      label: base.label,
      theme,
      icon,
      isDay: daytime,
    };
  }

  /**
   * Mencari kota di seluruh dunia menggunakan Open-Meteo Geocoding API.
   */
  async function searchCities(query, count = 6) {
    const cleaned = String(query || '').trim();
    if (cleaned.length < 2) return [];

    const params = new URLSearchParams({
      name: cleaned,
      count: String(count),
      language: 'id',
      format: 'json',
    });

    const data = await fetchJson(`${ENDPOINTS.GEOCODING}?${params.toString()}`);
    if (!data || !Array.isArray(data.results)) {
      return [];
    }

    return data.results.map((item) => ({
      id: global.AtmosferaDB.buildCityId(item.latitude, item.longitude),
      name: item.name,
      admin1: item.admin1 || '',
      country: item.country || '',
      countryCode: (item.country_code || '').toUpperCase(),
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone || 'auto',
      population: item.population || 0,
    }));
  }

  /**
   * Mengubah koordinat GPS menjadi nama kota yang mudah dibaca.
   */
  async function reverseGeocode(latitude, longitude) {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      localityLanguage: 'id',
    });

    try {
      const data = await fetchJson(`${ENDPOINTS.REVERSE_GEO}?${params.toString()}`, 8000);
      const cityName =
        data.city ||
        data.locality ||
        data.principalSubdivision ||
        'Lokasi Anda';

      return {
        id: global.AtmosferaDB.buildCityId(latitude, longitude),
        name: cityName,
        admin1: data.principalSubdivision || '',
        country: data.countryName || '',
        countryCode: (data.countryCode || '').toUpperCase(),
        latitude: Number(latitude),
        longitude: Number(longitude),
        timezone: 'auto',
      };
    } catch {
      // Fallback jika reverse geocoding gagal
      return {
        id: global.AtmosferaDB.buildCityId(latitude, longitude),
        name: 'Lokasi GPS',
        admin1: '',
        country: `${Number(latitude).toFixed(2)}°, ${Number(longitude).toFixed(2)}°`,
        countryCode: '',
        latitude: Number(latitude),
        longitude: Number(longitude),
        timezone: 'auto',
      };
    }
  }

  /**
   * Mengambil data cuaca lengkap (saat ini, 24 jam ke depan, & prakiraan 7 hari)
   * dari Open-Meteo Forecast API lalu memformatnya agar mudah dikonsumsi UI.
   */
  async function getWeatherByCoords(latitude, longitude) {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: [
        'temperature_2m',
        'relative_humidity_2m',
        'apparent_temperature',
        'is_day',
        'precipitation',
        'weather_code',
        'cloud_cover',
        'pressure_msl',
        'wind_speed_10m',
        'wind_direction_10m',
        'wind_gusts_10m',
      ].join(','),
      hourly: [
        'temperature_2m',
        'relative_humidity_2m',
        'apparent_temperature',
        'precipitation_probability',
        'precipitation',
        'weather_code',
        'uv_index',
        'visibility',
        'wind_speed_10m',
        'is_day',
      ].join(','),
      daily: [
        'weather_code',
        'temperature_2m_max',
        'temperature_2m_min',
        'apparent_temperature_max',
        'apparent_temperature_min',
        'sunrise',
        'sunset',
        'uv_index_max',
        'precipitation_sum',
        'precipitation_probability_max',
        'wind_speed_10m_max',
      ].join(','),
      timezone: 'auto',
      forecast_days: '7',
    });

    const raw = await fetchJson(`${ENDPOINTS.FORECAST}?${params.toString()}`, 12000);
    if (!raw || !raw.current || !raw.hourly || !raw.daily) {
      throw new Error('Format data cuaca dari API tidak lengkap.');
    }

    // Temukan indeks jam saat ini berdasarkan waktu lokal kota (format YYYY-MM-DDTHH)
    const currentHourPrefix = String(raw.current.time || '').slice(0, 13);
    let startIndex = raw.hourly.time.findIndex((t) => String(t).startsWith(currentHourPrefix));
    if (startIndex < 0) startIndex = 0;

    // Ekstrak tepat 24 jam mendatang
    const hourly24 = [];
    for (let i = startIndex; i < Math.min(startIndex + 24, raw.hourly.time.length); i += 1) {
      hourly24.push({
        time: raw.hourly.time[i],
        hourLabel: formatHourLabel(raw.hourly.time[i]),
        isNow: i === startIndex,
        temperature: Number(raw.hourly.temperature_2m[i] ?? 0),
        feelsLike: Number(raw.hourly.apparent_temperature[i] ?? 0),
        humidity: Number(raw.hourly.relative_humidity_2m[i] ?? 0),
        rainProb: Number(raw.hourly.precipitation_probability[i] ?? 0),
        precipitation: Number(raw.hourly.precipitation[i] ?? 0),
        weatherCode: Number(raw.hourly.weather_code[i] ?? 0),
        uvIndex: Number(raw.hourly.uv_index[i] ?? 0),
        visibility: Number(raw.hourly.visibility[i] ?? 10000),
        windSpeed: Number(raw.hourly.wind_speed_10m[i] ?? 0),
        isDay: Number(raw.hourly.is_day[i] ?? 1),
      });
    }

    // Ekstrak 7 hari prakiraan
    const daily7 = raw.daily.time.map((dateStr, i) => ({
      date: dateStr,
      dayName: formatDayName(dateStr, i),
      dateLabel: formatDateShort(dateStr),
      weatherCode: Number(raw.daily.weather_code[i] ?? 0),
      tempMax: Number(raw.daily.temperature_2m_max[i] ?? 0),
      tempMin: Number(raw.daily.temperature_2m_min[i] ?? 0),
      feelsMax: Number(raw.daily.apparent_temperature_max[i] ?? 0),
      feelsMin: Number(raw.daily.apparent_temperature_min[i] ?? 0),
      sunrise: raw.daily.sunrise[i] || '',
      sunset: raw.daily.sunset[i] || '',
      uvMax: Number(raw.daily.uv_index_max[i] ?? 0),
      precipSum: Number(raw.daily.precipitation_sum[i] ?? 0),
      rainProbMax: Number(raw.daily.precipitation_probability_max[i] ?? 0),
      windMax: Number(raw.daily.wind_speed_10m_max[i] ?? 0),
    }));

    const currentHourData = hourly24[0] || {};

    return {
      meta: {
        latitude: raw.latitude,
        longitude: raw.longitude,
        timezone: raw.timezone || 'auto',
        timezoneAbbr: raw.timezone_abbreviation || '',
        elevation: raw.elevation ?? null,
        fetchedAt: new Date().toISOString(),
      },
      current: {
        time: raw.current.time,
        temperature: Number(raw.current.temperature_2m ?? 0),
        feelsLike: Number(raw.current.apparent_temperature ?? 0),
        humidity: Number(raw.current.relative_humidity_2m ?? 0),
        isDay: Number(raw.current.is_day ?? 1),
        precipitation: Number(raw.current.precipitation ?? 0),
        weatherCode: Number(raw.current.weather_code ?? 0),
        cloudCover: Number(raw.current.cloud_cover ?? 0),
        pressure: Number(raw.current.pressure_msl ?? 0),
        windSpeed: Number(raw.current.wind_speed_10m ?? 0),
        windDirection: Number(raw.current.wind_direction_10m ?? 0),
        windGusts: Number(raw.current.wind_gusts_10m ?? 0),
        uvIndex: Number(currentHourData.uvIndex ?? 0),
        visibility: Number(currentHourData.visibility ?? 10000),
      },
      hourly: hourly24,
      daily: daily7,
    };
  }

  /**
   * Mengambil suhu & kode cuaca saat ini untuk banyak kota favorit sekaligus
   * memanfaatkan fitur multi-koordinat Open-Meteo dalam 1 kali HTTP request.
   */
  async function getBatchCurrentWeather(cities) {
    if (!Array.isArray(cities) || cities.length === 0) return {};

    const lats = cities.map((c) => Number(c.latitude).toFixed(3)).join(',');
    const lons = cities.map((c) => Number(c.longitude).toFixed(3)).join(',');

    const params = new URLSearchParams({
      latitude: lats,
      longitude: lons,
      current: 'temperature_2m,weather_code,is_day',
      timezone: 'auto',
    });

    const data = await fetchJson(`${ENDPOINTS.FORECAST}?${params.toString()}`, 10000);
    const list = Array.isArray(data) ? data : [data];

    const resultMap = {};
    cities.forEach((city, idx) => {
      const entry = list[idx];
      if (entry && entry.current) {
        resultMap[city.id] = {
          temp: Number(entry.current.temperature_2m ?? 0),
          weatherCode: Number(entry.current.weather_code ?? 0),
          isDay: Number(entry.current.is_day ?? 1),
        };
      }
    });
    return resultMap;
  }

  /* ==================== HELPER KONVERSI & FORMAT ==================== */

  function convertTemp(tempC, unit = 'C') {
    const val = Number(tempC);
    if (Number.isNaN(val)) return 0;
    return unit === 'F' ? (val * 9) / 5 + 32 : val;
  }

  function formatTemp(tempC, unit = 'C', withUnit = true) {
    const rounded = Math.round(convertTemp(tempC, unit));
    return withUnit ? `${rounded}°${unit === 'F' ? 'F' : ''}` : `${rounded}°`;
  }

  function formatWind(speedKmh, unit = 'C') {
    const val = Number(speedKmh) || 0;
    if (unit === 'F') {
      return `${(val * 0.621371).toFixed(1)} mph`;
    }
    return `${val.toFixed(1)} km/j`;
  }

  function formatVisibility(meters) {
    const m = Number(meters);
    if (Number.isNaN(m) || m <= 0) return '—';
    return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
  }

  function getCompassDirection(degrees) {
    const dirs = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
    const index = Math.round((((Number(degrees) || 0) % 360) + 360) % 360 / 45) % 8;
    return dirs[index];
  }

  function getUvInfo(uv) {
    const val = Number(uv) || 0;
    if (val < 3) return { level: 'Rendah', desc: 'Aman beraktivitas di luar ruangan.', percent: (val / 11) * 100 };
    if (val < 6) return { level: 'Sedang', desc: 'Gunakan kacamata hitam atau tabir surya.', percent: (val / 11) * 100 };
    if (val < 8) return { level: 'Tinggi', desc: 'Kurangi paparan langsung pukul 10.00–15.00.', percent: (val / 11) * 100 };
    if (val < 11) return { level: 'Sangat Tinggi', desc: 'Wajib tabir surya SPF 30+ dan pelindung kepala.', percent: (val / 11) * 100 };
    return { level: 'Ekstrem', desc: 'Hindari sinar matahari langsung tanpa perlindungan.', percent: 98 };
  }

  function getHumidityDesc(h) {
    const val = Number(h) || 0;
    if (val < 35) return 'Udara cenderung kering, perbanyak minum air.';
    if (val <= 65) return 'Tingkat kelembaban nyaman.';
    if (val <= 82) return 'Cukup lembap, terasa sedikit gerah.';
    return 'Sangat lembap, berpotensi kabut atau hujan.';
  }

  function getPressureDesc(p) {
    const val = Number(p) || 1013;
    if (val < 1005) return 'Tekanan rendah — indikasi cuaca labil / hujan.';
    if (val <= 1020) return 'Tekanan normal dan relatif stabil.';
    return 'Tekanan tinggi — umumnya cuaca lebih cerah.';
  }

  function getVisibilityDesc(m) {
    const km = (Number(m) || 0) / 1000;
    if (km >= 10) return 'Pandangan sangat jernih.';
    if (km >= 5) return 'Pandangan cukup baik.';
    if (km >= 2) return 'Pandangan sedikit berkurang (kabut tipis/hujan).';
    return 'Jarak pandang terbatas, hati-hati berkendara.';
  }

  function formatHourLabel(isoLocal) {
    const parts = String(isoLocal || '').split('T');
    return parts[1] ? parts[1].slice(0, 5) : '--:--';
  }

  function formatTimeFromIso(isoLocal) {
    return formatHourLabel(isoLocal);
  }

  function formatDaylightDuration(sunriseIso, sunsetIso) {
    if (!sunriseIso || !sunsetIso) return '—';
    const start = new Date(sunriseIso).getTime();
    const end = new Date(sunsetIso).getTime();
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return '—';
    const diffMin = Math.round((end - start) / 60000);
    const hours = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    return `${hours} jam ${mins} mnt`;
  }

  function formatDayName(dateStr, index) {
    if (index === 0) return 'Hari Ini';
    if (index === 1) return 'Besok';
    const date = new Date(`${dateStr}T12:00:00`);
    return date.toLocaleDateString('id-ID', { weekday: 'long' });
  }

  function formatDateShort(dateStr) {
    const date = new Date(`${dateStr}T12:00:00`);
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  }

  /**
   * Menghasilkan ikon SVG cuaca inline yang tajam (tanpa ketergantungan URL gambar).
   */
  function createWeatherIconSVG(iconType) {
    const svgs = {
      sun: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="32" r="14" fill="#fbbf24"/>
        <circle cx="32" cy="32" r="14" stroke="#f59e0b" stroke-width="2"/>
        <g stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round">
          <path d="M32 6v7M32 51v7M6 32h7M51 32h7M13.6 13.6l5 5M45.4 45.4l5 5M13.6 50.4l5-5M45.4 18.6l5-5"/>
        </g>
      </svg>`,
      moon: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M45.5 39.2A18 18 0 1 1 24.8 18.5 14 14 0 0 0 45.5 39.2Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
        <circle cx="44" cy="18" r="2" fill="#fde68a"/>
        <circle cx="51" cy="26" r="1.5" fill="#fde68a"/>
        <circle cx="38" cy="11" r="1.2" fill="#ffffff"/>
      </svg>`,
      'partly-cloudy': `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="24" cy="22" r="10" fill="#fbbf24"/>
        <g stroke="#fbbf24" stroke-width="2.6" stroke-linecap="round">
          <path d="M24 6v4M8 22h4M12.7 10.7l2.8 2.8M35.3 10.7l-2.8 2.8"/>
        </g>
        <path d="M20 46h26a9 9 0 0 0 1.2-17.92A11.5 11.5 0 0 0 25 27a8.5 8.5 0 0 0-5 19Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
      </svg>`,
      'partly-cloudy-night': `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M35 27a11 11 0 1 1-11.8-13.5 8.5 8.5 0 0 0 11.8 13.5Z" fill="#e2e8f0"/>
        <path d="M20 46h26a9 9 0 0 0 1.2-17.92A11.5 11.5 0 0 0 25 27a8.5 8.5 0 0 0-5 19Z" fill="#cbd5e1" stroke="#94a3b8" stroke-width="2"/>
      </svg>`,
      cloud: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 45h28a9.5 9.5 0 0 0 1.2-18.92A12.5 12.5 0 0 0 23.2 25 9 9 0 0 0 18 45Z" fill="#cbd5e1" stroke="#94a3b8" stroke-width="2"/>
      </svg>`,
      fog: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 35h28a8.5 8.5 0 0 0 1-16.94 11 11 0 0 0-21.2-1A8 8 0 0 0 18 35Z" fill="#cbd5e1"/>
        <g stroke="#94a3b8" stroke-width="3.2" stroke-linecap="round">
          <path d="M14 42h36"/><path d="M18 49h28"/><path d="M12 56h40" opacity="0.65"/>
        </g>
      </svg>`,
      drizzle: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 39h28a9 9 0 0 0 1.2-17.92A11.5 11.5 0 0 0 24.4 20 8.5 8.5 0 0 0 18 39Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
        <g stroke="#38bdf8" stroke-width="3" stroke-linecap="round">
          <path d="M22 45l-2 6"/><path d="M32 45l-2 6"/><path d="M42 45l-2 6"/>
        </g>
      </svg>`,
      rain: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 37h28a9 9 0 0 0 1.2-17.92A11.5 11.5 0 0 0 24.4 18 8.5 8.5 0 0 0 18 37Z" fill="#94a3b8" stroke="#64748b" stroke-width="2"/>
        <g stroke="#0ea5e9" stroke-width="3.2" stroke-linecap="round">
          <path d="M21 43l-3 10"/><path d="M32 43l-3 10"/><path d="M43 43l-3 10"/>
        </g>
      </svg>`,
      'heavy-rain': `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 35h28a9 9 0 0 0 1.2-17.92A11.
