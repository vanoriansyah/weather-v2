/**
 * ============================================================================
 * ATMOSFERA V2 — DATA WEB & API PUBLIK TAMBAHAN (js/web.js)
 * Mengintegrasikan 3 layanan publik gratis tanpa API key:
 * 1. Open-Meteo Air Quality API — Indeks Kualitas Udara (US AQI, PM2.5, PM10, O3, NO2, CO)
 * 2. NASA EONET v3 API — Pantauan fenomena alam & cuaca ekstrem global real-time
 * 3. Spaceflight News API v4 — Artikel terbaru seputar cuaca, satelit bumi & iklim
 * Selain itu berisi generator rekomendasi aktivitas cerdas harian.
 * Diekspor ke namespace global: window.AtmosferaWeb
 * ============================================================================
 */
(function (global) {
  'use strict';

  const ENDPOINTS = {
    AIR_QUALITY: 'https://air-quality-api.open-meteo.com/v1/air-quality',
    NASA_EONET: 'https://eonet.gsfc.nasa.gov/api/v3/events',
    NEWS_V4: 'https://api.spaceflightnewsapi.net/v4/articles/',
  };

  // Pemetaan kategori NASA EONET v3 ke Bahasa Indonesia
  const EVENT_CATEGORY_LABELS = {
    severeStorms: 'Badai Ekstrem',
    wildfires: 'Kebakaran Hutan',
    volcanoes: 'Gunung Api',
    seaLakeIce: 'Es & Laut',
    floods: 'Banjir',
    earthquakes: 'Gempa Bumi',
    landslides: 'Tanah Longsor',
    drought: 'Kekeringan',
    dustHaze: 'Debu & Asap',
    tempExtremes: 'Suhu Ekstrem',
    snow: 'Salju Ekstrem',
  };

  async function fetchJsonWithTimeout(url, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 1. Mengambil data Kualitas Udara (AQI) untuk koordinat kota aktif.
   */
  async function getAirQuality(latitude, longitude) {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: 'us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,dust',
      timezone: 'auto',
    });

    const data = await fetchJsonWithTimeout(`${ENDPOINTS.AIR_QUALITY}?${params.toString()}`, 10000);
    if (!data || !data.current) {
      throw new Error('Data kualitas udara tidak tersedia.');
    }

    const aqi = Number(data.current.us_aqi ?? 0);
    const category = getAqiCategory(aqi);

    return {
      aqi,
      category,
      pm2_5: Number(data.current.pm2_5 ?? 0),
      pm10: Number(data.current.pm10 ?? 0),
      ozone: Number(data.current.ozone ?? 0),
      no2: Number(data.current.nitrogen_dioxide ?? 0),
      co: Number(data.current.carbon_monoxide ?? 0),
      dust: Number(data.current.dust ?? 0),
      updatedAt: data.current.time || new Date().toISOString(),
    };
  }

  /**
   * Kategori US AQI (0–500) beserta warna indikator dan saran kesehatan.
   */
  function getAqiCategory(aqi) {
    const val = Number(aqi) || 0;
    if (val <= 50) {
      return {
        label: 'Baik',
        color: '#10b981',
        advice: 'Kualitas udara sangat bersih. Ideal untuk olahraga dan aktivitas luar ruangan.',
      };
    }
    if (val <= 100) {
      return {
        label: 'Sedang',
        color: '#eab308',
        advice: 'Kualitas udara dapat diterima. Kelompok sangat sensitif sebaiknya memantau gejala.',
      };
    }
    if (val <= 150) {
      return {
        label: 'Kurang Sehat (Sensitif)',
        color: '#f97316',
        advice: 'Anak-anak, lansia, dan penderita asma sebaiknya mengurangi aktivitas berat di luar.',
      };
    }
    if (val <= 200) {
      return {
        label: 'Tidak Sehat',
        color: '#ef4444',
        advice: 'Gunakan masker saat di luar ruangan dan tutup ventilasi jika udara berbau asap.',
      };
    }
    if (val <= 300) {
      return {
        label: 'Sangat Tidak Sehat',
        color: '#a855f7',
        advice: 'Hindari aktivitas di luar ruangan sebisa mungkin. Aktifkan pembersih udara di dalam.',
      };
    }
    return {
      label: 'Berbahaya',
      color: '#7f1d1d',
      advice: 'Peringatan darurat udara! Tetap berada di dalam ruangan dengan udara tersaring.',
    };
  }

  /**
   * 2. Mengambil daftar fenomena alam aktif terkini dari NASA EONET v3.
   */
  async function getNaturalEvents(limit = 12) {
    const params = new URLSearchParams({
      status: 'open',
      limit: String(limit),
      days: '60',
    });

    const data = await fetchJsonWithTimeout(`${ENDPOINTS.NASA_EONET}?${params.toString()}`, 12000);
    if (!data || !Array.isArray(data.events)) {
      return [];
    }

    return data.events.map((ev) => {
      const cat = (ev.categories && ev.categories[0]) || { id: 'other', title: 'Fenomena Alam' };
      const geomList = Array.isArray(ev.geometry) ? ev.geometry : [];
      const latestGeom = geomList[geomList.length - 1] || {};
      const coords = Array.isArray(latestGeom.coordinates) ? latestGeom.coordinates : null;
      const source = (ev.sources && ev.sources[0]) || null;

      return {
        id: ev.id,
        title: ev.title,
        categoryId: cat.id,
        categoryLabel: EVENT_CATEGORY_LABELS[cat.id] || cat.title,
        date: latestGeom.date || '',
        longitude: coords && typeof coords[0] === 'number' ? coords[0] : null,
        latitude: coords && typeof coords[1] === 'number' ? coords[1] : null,
        sourceUrl: source ? source.url : ev.link || 'https://eonet.gsfc.nasa.gov/',
        sourceId: source ? source.id : 'NASA',
      };
    });
  }

  /**
   * 3. Mengambil artikel berita seputar cuaca, iklim & satelit bumi
   * dari Spaceflight News API v4 (tanpa API key & CORS ramah browser).
   */
  async function getWeatherNews(limit = 6) {
    const buildUrl = (keyword) => {
      const params = new URLSearchParams({
        limit: String(limit),
        search: keyword,
      });
      return `${ENDPOINTS.NEWS_V4}?${params.toString()}`;
    };

    let data = await fetchJsonWithTimeout(buildUrl('weather'), 11000);
    let results = Array.isArray(data && data.results) ? data.results : [];

    // Jika hasil kata kunci "weather" terlalu sedikit, perluas dengan "climate"
    if (results.length < 3) {
      const fallbackData = await fetchJsonWithTimeout(buildUrl('climate'), 11000);
      if (fallbackData && Array.isArray(fallbackData.results)) {
        const existingIds = new Set(results.map((item) => item.id));
        fallbackData.results.forEach((item) => {
          if (!existingIds.has(item.id) && results.length < limit) {
            results.push(item);
          }
        });
      }
    }

    return results.map((item) => ({
      id: item.id,
      title: item.title || 'Berita Cuaca & Satelit',
      summary: item.summary || 'Klik baca selengkapnya untuk melihat detail laporan terbaru.',
      url: item.url || 'https://spaceflightnewsapi.net/',
      imageUrl: item.image_url || '',
      newsSite: item.news_site || 'Space News',
      publishedAt: item.published_at || '',
    }));
  }

  /**
   * 4. Menghasilkan saran cerdas lokal berdasarkan data cuaca kota aktif.
   */
  function generateSmartAdvice(current, hourly = [], todayDaily = {}) {
    const tips = [];
    const temp = Number(current.temperature ?? 25);
    const rainProb = Number(todayDaily.rainProbMax ?? (hourly[0] ? hourly[0].rainProb : 0));
    const uvMax = Number(todayDaily.uvMax ?? current.uvIndex ?? 0);
    const wind = Number(current.windSpeed ?? 0);
    const vis = Number(current.visibility ?? 10000);

    // Pakaian
    if (temp >= 31) {
      tips.push({
        icon: 'shirt',
        title: 'Pakaian Sejuk',
        text: 'Cuaca cukup panas. Pilih pakaian tipis berbahan katun yang menyerap keringat dan minum air secara rutin.',
      });
    } else if (temp >= 23) {
      tips.push({
        icon: 'shirt',
        title: 'Pakaian Nyaman',
        text: 'Suhu hangat dan ideal. Kaos, kemeja santai, atau pakaian kerja standar terasa nyaman seharian.',
      });
    } else if (temp >= 15) {
      tips.push({
        icon: 'shirt',
        title: 'Gunakan Lapisan Ringan',
        text: 'Udara terasa sejuk. Jaket tipis, kardigan, atau lengan panjang sangat direkomendasikan.',
      });
    } else {
      tips.push({
        icon: 'shirt',
        title: 'Pakaian Hangat',
        text: 'Suhu rendah! Gunakan jaket tebal, sweater, atau syal agar tubuh tetap hangat.',
      });
    }

    // Hujan & Payung
    if (rainProb >= 60 || Number(current.precipitation) > 0) {
      tips.push({
        icon: 'umbrella',
        title: 'Siapkan Payung / Jas Hujan',
        text: `Peluang hujan hari ini cukup tinggi (${Math.round(rainProb)}%). Sebaiknya bawa payung lipat saat bepergian.`,
      });
    } else if (rainProb >= 30) {
      tips.push({
        icon: 'umbrella',
        title: 'Waspada Hujan Lokal',
        text: `Ada potensi hujan ringan (${Math.round(rainProb)}%). Periksa grafik per jam sebelum menjemur atau keluar lama.`,
      });
    } else {
      tips.push({
        icon: 'check',
        title: 'Aman dari Hujan',
        text: 'Peluang hujan rendah hari ini. Waktu yang tepat untuk mencuci kendaraan atau kegiatan luar ruangan.',
      });
    }

    // Perlindungan UV
    if (uvMax >= 6) {
      tips.push({
        icon: 'sun',
        title: 'Perlindungan UV Wajib',
        text: `Indeks UV maksimum mencapai ${uvMax.toFixed(1)}. Pakai tabir surya SPF 30+, topi, dan kacamata hitam.`,
      });
    } else {
      tips.push({
        icon: 'sun',
        title: 'Paparan UV Moderat',
        text: `Indeks UV maksimum ${uvMax.toFixed(1)}. Tetap jaga kesehatan kulit jika berada di bawah terik siang hari.`,
      });
    }

    // Perjalanan & Berkendara
    if (wind >= 30 || vis < 4000) {
      tips.push({
        icon: 'car',
        title: 'Hati-hati di Jalan',
        text: wind >= 30
          ? `Angin cukup kencang (${wind.toFixed(1)} km/j). Waspadai dahan pohon dan kendaraan tinggi saat berkendara.`
          : 'Jarak pandang berkurang akibat kabut atau hujan. Nyalakan lampu kendaraan dan jaga jarak aman.',
      });
    } else {
      tips.push({
        icon: 'car',
        title: 'Kondisi Perjalanan Kondusif',
        text: 'Kecepatan angin dan jarak pandang berada dalam batas aman untuk berkendara maupun aktivitas luar.',
      });
    }

    return tips;
  }

  /**
   * Memformat tanggal ISO ke teks waktu relatif Bahasa Indonesia (mis. "3 jam lalu").
   */
  function formatRelativeTime(isoString) {
    if (!isoString) return 'Baru saja';
    const time = new Date(isoString).getTime();
    if (Number.isNaN(time)) return '—';

    const diffSec = Math.floor((Date.now() - time) / 1000);
    if (diffSec < 60) return 'Baru saja';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} mnt lalu`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour} jam lalu`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 30) return `${diffDay} hari lalu`;
    return new Date(time).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  global.AtmosferaWeb = {
    getAirQuality,
    getAqiCategory,
    getNaturalEvents,
    getWeatherNews,
    generateSmartAdvice,
    formatRelativeTime,
  };
})(window);
