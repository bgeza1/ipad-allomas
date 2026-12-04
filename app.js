(function () {
  'use strict';

  // --- Konfiguráció ---
  var DEFAULT_SAVED_CITIES = [
    { name: 'Budapest', lat: 47.4979, lon: 19.0402 },
    { name: 'Debrecen', lat: 47.5316, lon: 21.6273 },
    { name: 'Szeged',   lat: 46.2530, lon: 20.1414 },
    { name: 'Pécs',     lat: 46.0727, lon: 18.2323 },
    { name: 'Győr',     lat: 47.6875, lon: 17.6504 }
  ];

  var RSS_FEEDS = [
    { id: 'telex', name: 'Telex', badgeClass: 'badge-telex', url: 'https://telex.hu/rss' },
    { id: '24hu', name: '24.hu', badgeClass: 'badge-24hu', url: 'https://24.hu/feed/' },
    { id: 'hvg', name: 'HVG', badgeClass: 'badge-hvg', url: 'https://hvg.hu/rss' }
  ];

  var BUDAPEST_LOCAL_BGS = [
    'img/bg-twilight.jpg',
    'img/bg-day.jpg',
    'img/bg-rain.jpg'
  ];

  var MONTHS_HU = [
    'január', 'február', 'március', 'április', 'május', 'június',
    'július', 'augusztus', 'szeptember', 'október', 'november', 'december'
  ];

  var DAYS_HU = [
    'vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'
  ];

  // --- Állapot ---
  var savedCities = loadSavedCities();
  var activeCityIdx = loadActiveCityIdx();
  var currentCity = savedCities[activeCityIdx] || savedCities[0];
  var cityPhotosCache = loadCityPhotosCache();
  var activeCityPhotos = BUDAPEST_LOCAL_BGS;
  var cityPhotoIndex = 0;
  var lastWeatherCode = null;
  var allArticles = [];
  var isDimmed = false;

  // --- Segédfüggvények ---
  function padZero(num) {
    return num < 10 ? '0' + num : '' + num;
  }

  function cloneDefaultCities() {
    var list = [];
    for (var i = 0; i < DEFAULT_SAVED_CITIES.length; i++) {
      list.push({
        name: DEFAULT_SAVED_CITIES[i].name,
        lat: DEFAULT_SAVED_CITIES[i].lat,
        lon: DEFAULT_SAVED_CITIES[i].lon
      });
    }
    return list;
  }

  function loadSavedCities() {
    try {
      var saved = localStorage.getItem('ipad_station_saved_cities');
      if (saved) {
        var parsed = JSON.parse(saved);
        if (parsed && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {}
    return cloneDefaultCities();
  }

  function persistSavedCities() {
    try {
      localStorage.setItem('ipad_station_saved_cities', JSON.stringify(savedCities));
      localStorage.setItem('ipad_station_city_idx', '' + activeCityIdx);
    } catch (e) {}
  }

  function loadActiveCityIdx() {
    try {
      var raw = localStorage.getItem('ipad_station_city_idx');
      var idx = parseInt(raw, 10);
      if (!isNaN(idx) && idx >= 0 && idx < savedCities.length) {
        return idx;
      }
    } catch (e) {}
    return 0;
  }

  function selectCityByIndex(idx) {
    if (savedCities.length === 0) return;
    if (idx < 0) idx = savedCities.length - 1;
    if (idx >= savedCities.length) idx = 0;
    activeCityIdx = idx;
    currentCity = savedCities[activeCityIdx];
    persistSavedCities();
    renderCityDots();

    var card = document.getElementById('weather-card');
    if (card) {
      card.className = 'glass-card weather-card swipe-pulse';
      setTimeout(function () {
        card.className = 'glass-card weather-card';
      }, 180);
    }
    fetchWeather();
    loadCityBackgrounds(currentCity.name);
  }

  function addAndSelectCity(city) {
    for (var i = 0; i < savedCities.length; i++) {
      if (savedCities[i].name.toLowerCase() === city.name.toLowerCase()) {
        selectCityByIndex(i);
        return;
      }
    }
    savedCities.push(city);
    selectCityByIndex(savedCities.length - 1);
  }

  function removeSavedCity(idx) {
    if (savedCities.length <= 1) return;
    savedCities.splice(idx, 1);
    if (activeCityIdx >= savedCities.length) {
      activeCityIdx = savedCities.length - 1;
    } else if (idx < activeCityIdx) {
      activeCityIdx--;
    }
    currentCity = savedCities[activeCityIdx];
    persistSavedCities();
    renderSavedCitiesModal();
    renderCityDots();
    fetchWeather();
    loadCityBackgrounds(currentCity.name);
  }

  function renderCityDots() {
    var dotsEl = document.getElementById('city-dots');
    if (!dotsEl) return;
    if (savedCities.length <= 1) {
      dotsEl.innerHTML = '';
      return;
    }
    var html = '';
    for (var i = 0; i < savedCities.length; i++) {
      html += '<span class="city-dot' + (i === activeCityIdx ? ' active' : '') + '" data-idx="' + i + '"></span>';
    }
    dotsEl.innerHTML = html;

    var dots = dotsEl.getElementsByClassName('city-dot');
    for (var j = 0; j < dots.length; j++) {
      dots[j].onclick = function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        selectCityByIndex(parseInt(this.getAttribute('data-idx'), 10));
      };
    }
  }

  function renderSavedCitiesModal() {
    var listEl = document.getElementById('saved-cities-list');
    if (!listEl) return;
    var html = '';
    var canDelete = savedCities.length > 1;
    for (var i = 0; i < savedCities.length; i++) {
      var isAct = i === activeCityIdx;
      html += '<div class="saved-city-chip' + (isAct ? ' active' : '') + '">' +
        '<button type="button" class="saved-city-select" data-idx="' + i + '">' + escapeHtml(savedCities[i].name) + '</button>' +
        (canDelete ? '<button type="button" class="saved-city-del" data-del="' + i + '" title="Törlés">&times;</button>' : '') +
      '</div>';
    }
    listEl.innerHTML = html;

    var selBtns = listEl.getElementsByClassName('saved-city-select');
    for (var j = 0; j < selBtns.length; j++) {
      selBtns[j].onclick = function () {
        selectCityByIndex(parseInt(this.getAttribute('data-idx'), 10));
        closeCityModal();
      };
    }

    var delBtns = listEl.getElementsByClassName('saved-city-del');
    for (var k = 0; k < delBtns.length; k++) {
      delBtns[k].onclick = function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        removeSavedCity(parseInt(this.getAttribute('data-del'), 10));
      };
    }
  }

  function loadBgMode() {
    try {
      var saved = localStorage.getItem('ipad_station_bg');
      if (saved && BG_MODES.indexOf(saved) !== -1) {
        return saved;
      }
    } catch (e) {}
    return 'auto';
  }

  function saveBgMode(mode) {
    bgMode = mode;
    try {
      localStorage.setItem('ipad_station_bg', mode);
    } catch (e) {}
  }

  function stripHtml(html) {
    if (!html) return '';
    var text = html.replace(/<[^>]*>/g, ' ');
    text = text.replace(/&amp;/g, '&')
               .replace(/&lt;/g, '<')
               .replace(/&gt;/g, '>')
               .replace(/&quot;/g, '"')
               .replace(/&#39;/g, "'")
               .replace(/&nbsp;/g, ' ');
    return text.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
  }

  function truncate(str, maxLen) {
    if (!str || str.length <= maxLen) return str || '';
    return str.substring(0, maxLen).replace(/\s+\S*$/, '') + '...';
  }

  function httpGetJson(url, onSuccess, onError) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.timeout = 12000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            var data = JSON.parse(xhr.responseText);
            onSuccess(data);
          } catch (e) {
            if (onError) onError(e);
          }
        } else {
          if (onError) onError(new Error('HTTP ' + xhr.status));
        }
      }
    };
    xhr.ontimeout = function () {
      if (onError) onError(new Error('Időtúllépés'));
    };
    xhr.onerror = function () {
      if (onError) onError(new Error('Hálózati hiba'));
    };
    xhr.send();
  }

  function httpPostJson(url, bodyObj, onSuccess, onError) {
    var xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'text/plain');
    xhr.timeout = 12000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            var data = JSON.parse(xhr.responseText);
            onSuccess(data);
          } catch (e) {
            if (onError) onError(e);
          }
        } else {
          if (onError) onError(new Error('HTTP ' + xhr.status));
        }
      }
    };
    xhr.ontimeout = function () {
      if (onError) onError(new Error('Időtúllépés'));
    };
    xhr.onerror = function () {
      if (onError) onError(new Error('Hálózati hiba'));
    };
    xhr.send(JSON.stringify(bodyObj));
  }

  // --- Portfólió (9 eszköz, USD-ben számolva, óránként frissülve) ---
  var PORTFOLIO = [
    { tv: 'NASDAQ:QQQ',  symbol: 'QQQ',    name: 'Invesco QQQ',               units: 6.35341 },
    { tv: 'AMEX:VOO',    symbol: 'VOO',    name: 'Vanguard S&P 500 ETF',      units: 6.08179 },
    { tv: 'NASDAQ:NVDA', symbol: 'NVDA',   name: 'NVIDIA Corporation',        units: 14.61895 },
    { tv: 'NASDAQ:MSFT', symbol: 'MSFT',   name: 'Microsoft',                 units: 3.68504 },
    { tv: 'NASDAQ:AAPL', symbol: 'AAPL',   name: 'Apple',                     units: 2.05434 },
    { tv: 'LSE:SWDA',    symbol: 'SWDA.L', name: 'iShares Core MSCI World',   units: 4.601228 },
    { tv: 'NASDAQ:META', symbol: 'META',   name: 'Meta Platforms',            units: 0.43668 },
    { tv: 'NASDAQ:AMZN', symbol: 'AMZN',   name: 'Amazon.com',                units: 0.28751 },
    { tv: 'XETR:RHM',    symbol: 'RHM.DE', name: 'Rheinmetall AG',            units: 0.05388 }
  ];

  var latestPortfolioRows = [];

  function formatUsd(num) {
    var fixed = Math.abs(num).toFixed(2);
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (num < 0 ? '-$' : '$') + parts.join('.');
  }

  function formatNativePrice(price, currency) {
    if (currency === 'GBX') return '£' + (price / 100).toFixed(2);
    if (currency === 'GBP') return '£' + price.toFixed(2);
    if (currency === 'EUR') return '€' + price.toFixed(2);
    return '$' + price.toFixed(2);
  }

  function fetchPortfolio() {
    var tickers = [];
    for (var i = 0; i < PORTFOLIO.length; i++) {
      tickers.push(PORTFOLIO[i].tv);
    }
    tickers.push('FX_IDC:GBPUSD');
    tickers.push('FX_IDC:EURUSD');

    var payload = {
      symbols: { tickers: tickers },
      columns: ['close', 'change', 'change_abs', 'currency']
    };

    httpPostJson('https://scanner.tradingview.com/global/scan', payload, function (data) {
      if (!data || !data.data) return;

      var map = {};
      for (var j = 0; j < data.data.length; j++) {
        var item = data.data[j];
        if (item && item.s && item.d) {
          map[item.s] = item.d;
        }
      }

      var gbpUsd = (map['FX_IDC:GBPUSD'] && typeof map['FX_IDC:GBPUSD'][0] === 'number') ? map['FX_IDC:GBPUSD'][0] : 1.30;
      var eurUsd = (map['FX_IDC:EURUSD'] && typeof map['FX_IDC:EURUSD'][0] === 'number') ? map['FX_IDC:EURUSD'][0] : 1.09;

      var totalUsd = 0;
      var totalChangeUsd = 0;
      var totalPrevUsd = 0;
      var rows = [];

      for (var k = 0; k < PORTFOLIO.length; k++) {
        var pos = PORTFOLIO[k];
        var d = map[pos.tv];
        if (!d || typeof d[0] !== 'number') continue;

        var price = d[0];
        var pct = typeof d[1] === 'number' ? d[1] : 0;
        var absChg = typeof d[2] === 'number' ? d[2] : 0;
        var curr = d[3] || 'USD';

        var usdRate = 1;
        if (curr === 'GBX') usdRate = gbpUsd / 100;
        else if (curr === 'GBP') usdRate = gbpUsd;
        else if (curr === 'EUR') usdRate = eurUsd;

        var valUsd = price * usdRate * pos.units;
        var chgUsd = absChg * usdRate * pos.units;

        totalUsd += valUsd;
        totalChangeUsd += chgUsd;
        totalPrevUsd += (valUsd - chgUsd);

        rows.push({
          symbol: pos.symbol,
          name: pos.name,
          units: pos.units,
          price: price,
          currency: curr,
          pct: pct,
          valueUsd: valUsd,
          changeUsd: chgUsd
        });
      }

      if (rows.length === 0) return;

      rows.sort(function (a, b) {
        return b.valueUsd - a.valueUsd;
      });
      latestPortfolioRows = rows;

      var totalPct = totalPrevUsd > 0 ? (totalChangeUsd / totalPrevUsd) * 100 : 0;
      var isUp = totalChangeUsd >= 0;
      var dirClass = isUp ? 'up' : 'down';

      document.getElementById('portfolio-total').textContent = formatUsd(totalUsd);

      var pillEl = document.getElementById('portfolio-change-pill');
      pillEl.textContent = (isUp ? '+' : '') + totalPct.toFixed(2) + '%';
      pillEl.className = 'stock-pill ' + dirClass;

      var absEl = document.getElementById('portfolio-change-abs');
      absEl.textContent = (isUp ? '+' : '') + formatUsd(totalChangeUsd) + ' ma';
      absEl.className = 'portfolio-abs ' + dirClass;

      var now = new Date();
      document.getElementById('portfolio-updated').textContent =
        'Frissítve: ' + padZero(now.getHours()) + ':' + padZero(now.getMinutes());

      renderPortfolioBreakdown(totalUsd, totalChangeUsd, totalPct);
    }, function () {
      // Hiba esetén marad az utolsó sikeres érték
    });
  }

  function renderPortfolioBreakdown(totalUsd, totalChangeUsd, totalPct) {
    var subEl = document.getElementById('portfolio-modal-sub');
    var isUpTotal = totalChangeUsd >= 0;
    subEl.textContent = 'Összesen: ' + formatUsd(totalUsd) + ' (' +
      (isUpTotal ? '+' : '') + totalPct.toFixed(2) + '% ma)';

    var listEl = document.getElementById('portfolio-breakdown-list');
    var html = '';
    for (var i = 0; i < latestPortfolioRows.length; i++) {
      var r = latestPortfolioRows[i];
      var isUp = r.pct >= 0;
      var dirClass = isUp ? 'up' : 'down';
      html += '<div class="portfolio-row">' +
        '<div class="p-row-left">' +
          '<span class="p-row-sym">' + escapeHtml(r.symbol) + '</span>' +
          '<span class="p-row-name">' + escapeHtml(r.name) + ' &bull; ' + r.units + ' db &bull; ' + formatNativePrice(r.price, r.currency) + '</span>' +
        '</div>' +
        '<div class="p-row-right">' +
          '<div class="p-row-val">' + formatUsd(r.valueUsd) + '</div>' +
          '<div class="p-row-sub ' + dirClass + '">' + (isUp ? '+' : '') + r.pct.toFixed(2) + '% (' + (r.changeUsd >= 0 ? '+' : '') + formatUsd(r.changeUsd) + ')</div>' +
        '</div>' +
      '</div>';
    }
    listEl.innerHTML = html;
  }

  function openPortfolioModal() {
    document.getElementById('portfolio-modal').className = 'modal';
  }

  function closePortfolioModal() {
    document.getElementById('portfolio-modal').className = 'modal hidden';
  }

  // --- Városonkénti 3-4 háttérkép (Wikipedia + helyi Budapest képek, automatikus váltás) ---
  function loadCityPhotosCache() {
    try {
      var raw = localStorage.getItem('ipad_station_city_photos_v1');
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  }

  function saveCityPhotosCache() {
    try {
      localStorage.setItem('ipad_station_city_photos_v1', JSON.stringify(cityPhotosCache));
    } catch (e) {}
  }

  function setBackgroundUrl(url) {
    if (!url) return;
    var img = new Image();
    img.onload = function () {
      document.getElementById('bg-layer').style.backgroundImage = 'url("' + url + '")';
    };
    img.onerror = function () {
      document.getElementById('bg-layer').style.backgroundImage = 'url("' + BUDAPEST_LOCAL_BGS[0] + '")';
    };
    img.src = url;
  }

  function showCurrentCityPhoto() {
    if (!activeCityPhotos || activeCityPhotos.length === 0) {
      activeCityPhotos = BUDAPEST_LOCAL_BGS;
    }
    if (cityPhotoIndex >= activeCityPhotos.length) {
      cityPhotoIndex = 0;
    }
    setBackgroundUrl(activeCityPhotos[cityPhotoIndex]);
  }

  function nextCityPhoto() {
    if (!activeCityPhotos || activeCityPhotos.length <= 1) return;
    cityPhotoIndex = (cityPhotoIndex + 1) % activeCityPhotos.length;
    showCurrentCityPhoto();
  }

  function extractWikiPhotos(data) {
    var results = [];
    if (!data || !data.query || !data.query.pages) return results;
    var badRe = /map|flag|coat|logo|plan|crest|seal|wappen|cimer|címer|terkep|térkép|montage|collage|diagram|chart|graph|population|zászló|zaszlo|zsűri|zsuri|portrait|statue|emblem|location|locator|blank|18\d\d|19[0-7]\d/i;
    var pages = data.query.pages;
    for (var key in pages) {
      if (!pages.hasOwnProperty(key)) continue;
      var p = pages[key];
      if (!p || !p.imageinfo || !p.imageinfo[0]) continue;
      var ii = p.imageinfo[0];
      var title = p.title || '';
      if (ii.mime === 'image/jpeg' && ii.width > ii.height && ii.width >= 800 && ii.thumburl && !badRe.test(title)) {
        results.push(ii.thumburl);
      }
    }
    return results.slice(0, 4);
  }

  function fetchWikiCityPhotos(lang, cityName, onDone) {
    var url = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&titles=' +
      encodeURIComponent(cityName) +
      '&redirects=1&generator=images&gimlimit=30&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1280&format=json&origin=*';
    httpGetJson(url, function (data) {
      onDone(extractWikiPhotos(data));
    }, function () {
      onDone([]);
    });
  }

  function loadCityBackgrounds(cityName) {
    var key = (cityName || 'budapest').toLowerCase();
    cityPhotoIndex = 0;

    if (key === 'budapest') {
      activeCityPhotos = BUDAPEST_LOCAL_BGS;
      showCurrentCityPhoto();
      return;
    }

    if (cityPhotosCache[key] && cityPhotosCache[key].length > 0) {
      activeCityPhotos = cityPhotosCache[key];
      showCurrentCityPhoto();
      return;
    }

    fetchWikiCityPhotos('hu', cityName, function (huPhotos) {
      if (huPhotos.length >= 2) {
        cityPhotosCache[key] = huPhotos;
        saveCityPhotosCache();
        if (currentCity.name.toLowerCase() === key) {
          activeCityPhotos = huPhotos;
          cityPhotoIndex = 0;
          showCurrentCityPhoto();
        }
      } else {
        fetchWikiCityPhotos('en', cityName, function (enPhotos) {
          var combined = huPhotos.concat(enPhotos).slice(0, 4);
          if (combined.length > 0) {
            cityPhotosCache[key] = combined;
            saveCityPhotosCache();
            if (currentCity.name.toLowerCase() === key) {
              activeCityPhotos = combined;
              cityPhotoIndex = 0;
              showCurrentCityPhoto();
            }
          } else if (currentCity.name.toLowerCase() === key) {
            activeCityPhotos = BUDAPEST_LOCAL_BGS;
            showCurrentCityPhoto();
          }
        });
      }
    });
  }

  // --- Óra és Dátum ---
  function updateClock() {
    var now = new Date();
    var hours = padZero(now.getHours());
    var mins = padZero(now.getMinutes());
    var secs = padZero(now.getSeconds());

    var month = MONTHS_HU[now.getMonth()];
    var day = now.getDate();
    var weekday = DAYS_HU[now.getDay()];

    document.getElementById('clock-time').textContent = hours + ':' + mins;
    document.getElementById('clock-seconds').textContent = ':' + secs;
    document.getElementById('clock-date').textContent = month + ' ' + day + '. \u2022 ' + weekday;
  }

  // --- Modern, lágy színátmenetes időjárás SVG ikonok ---
  function getWeatherInfo(code, isNight) {
    if (code === 0) return { text: isNight ? 'Derült éjszaka' : 'Derült ég', icon: isNight ? 'moon' : 'sun' };
    if (code === 1 || code === 2) return { text: 'Gyengén felhős', icon: isNight ? 'partly-night' : 'partly' };
    if (code === 3) return { text: 'Borult', icon: 'cloud' };
    if (code === 45 || code === 48) return { text: 'Ködös', icon: 'fog' };
    if (code >= 51 && code <= 57) return { text: 'Szitálás', icon: 'rain' };
    if (code >= 61 && code <= 67) return { text: 'Eső', icon: 'rain' };
    if (code >= 71 && code <= 77) return { text: 'Havazás', icon: 'snow' };
    if (code >= 80 && code <= 82) return { text: 'Zápor', icon: 'rain' };
    if (code >= 85 && code <= 86) return { text: 'Hózápor', icon: 'snow' };
    if (code >= 95) return { text: 'Zivatar', icon: 'storm' };
    return { text: 'Változó', icon: isNight ? 'partly-night' : 'partly' };
  }

  function getWeatherSvg(type, uid) {
    var id = uid || 'w';
    if (type === 'sun') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs><radialGradient id="sg' + id + '" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#f59e0b"/></radialGradient></defs>' +
        '<circle cx="32" cy="32" r="15" fill="url(#sg' + id + ')"/>' +
        '<g stroke="#fbbf24" stroke-width="3.2" stroke-linecap="round" opacity="0.9">' +
          '<line x1="32" y1="7" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="57"/>' +
          '<line x1="7" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="57" y2="32"/>' +
          '<line x1="14.3" y1="14.3" x2="17.8" y2="17.8"/><line x1="46.2" y1="46.2" x2="49.7" y2="49.7"/>' +
          '<line x1="14.3" y1="49.7" x2="17.8" y2="46.2"/><line x1="46.2" y1="17.8" x2="49.7" y2="14.3"/>' +
        '</g></svg>';
    }
    if (type === 'moon') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs><linearGradient id="mg' + id + '" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient></defs>' +
        '<path d="M44 37A16 16 0 0 1 25 18a16 16 0 1 0 19 19z" fill="url(#mg' + id + ')"/></svg>';
    }
    if (type === 'partly') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs>' +
          '<radialGradient id="ps' + id + '" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#f59e0b"/></radialGradient>' +
          '<linearGradient id="pc' + id + '" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#cbd5e1"/></linearGradient>' +
        '</defs>' +
        '<circle cx="40" cy="22" r="11" fill="url(#ps' + id + ')"/>' +
        '<path d="M18 48h27a10 10 0 0 0 1.5-19.9A14 14 0 0 0 19 25a11 11 0 0 0-1 23z" fill="url(#pc' + id + ')"/></svg>';
    }
    if (type === 'partly-night') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs>' +
          '<linearGradient id="pm' + id + '" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="100%" stop-color="#93c5fd"/></linearGradient>' +
          '<linearGradient id="pnc' + id + '" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient>' +
        '</defs>' +
        '<path d="M49 28a12 12 0 0 1-14-14 12 12 0 1 0 14 14z" fill="url(#pm' + id + ')"/>' +
        '<path d="M16 49h27a10 10 0 0 0 1.5-19.9A14 14 0 0 0 17 26a11 11 0 0 0-1 23z" fill="url(#pnc' + id + ')"/></svg>';
    }
    if (type === 'cloud') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs><linearGradient id="cg' + id + '" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient></defs>' +
        '<path d="M18 47h28a11 11 0 0 0 2-21.8A15 15 0 0 0 19 21a13 13 0 0 0-1 26z" fill="url(#cg' + id + ')"/></svg>';
    }
    if (type === 'fog') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs><linearGradient id="fg' + id + '" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient></defs>' +
        '<path d="M18 37h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 14a12 12 0 0 0-2 23z" fill="url(#fg' + id + ')"/>' +
        '<line x1="14" y1="45" x2="50" y2="45" stroke="#94a3b8" stroke-width="3.5" stroke-linecap="round"/>' +
        '<line x1="19" y1="53" x2="45" y2="53" stroke="#64748b" stroke-width="3.5" stroke-linecap="round"/></svg>';
    }
    if (type === 'rain') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs><linearGradient id="rg' + id + '" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient></defs>' +
        '<path d="M18 38h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 15a12 12 0 0 0-2 23z" fill="url(#rg' + id + ')"/>' +
        '<line x1="23" y1="44" x2="19" y2="55" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/>' +
        '<line x1="34" y1="44" x2="30" y2="55" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/>' +
        '<line x1="45" y1="44" x2="41" y2="55" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/></svg>';
    }
    if (type === 'snow') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs><linearGradient id="sng' + id + '" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient></defs>' +
        '<path d="M18 38h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 15a12 12 0 0 0-2 23z" fill="url(#sng' + id + ')"/>' +
        '<circle cx="22" cy="48" r="3" fill="#e0f2fe"/><circle cx="32" cy="53" r="3" fill="#e0f2fe"/><circle cx="42" cy="48" r="3" fill="#e0f2fe"/></svg>';
    }
    if (type === 'storm') {
      return '<svg viewBox="0 0 64 64">' +
        '<defs><linearGradient id="stg' + id + '" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient></defs>' +
        '<path d="M18 38h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 15a12 12 0 0 0-2 23z" fill="url(#stg' + id + ')"/>' +
        '<polygon points="35,38 25,50 32,50 28,60 42,46 35,46" fill="#fbbf24"/></svg>';
    }
    return '';
  }

  function fetchWeather() {
    document.getElementById('city-name').textContent = currentCity.name;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' +
      encodeURIComponent(currentCity.lat) +
      '&longitude=' + encodeURIComponent(currentCity.lon) +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
      '&hourly=temperature_2m,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max' +
      '&timezone=auto&forecast_days=5';

    httpGetJson(url, function (data) {
      if (!data || !data.current) return;
      var cur = data.current;
      var isNight = cur.is_day === 0;
      lastWeatherCode = cur.weather_code;

      var info = getWeatherInfo(cur.weather_code, isNight);

      document.getElementById('weather-temp').textContent = Math.round(cur.temperature_2m) + '°';
      document.getElementById('weather-desc').textContent = info.text;
      document.getElementById('weather-icon').innerHTML = getWeatherSvg(info.icon, 'cur');
      document.getElementById('weather-feels').textContent = Math.round(cur.apparent_temperature) + '°';

      var precipText = '0 mm';
      if (data.daily && data.daily.precipitation_sum && data.daily.precipitation_sum.length > 0) {
        var pSum = data.daily.precipitation_sum[0];
        var pProb = (data.daily.precipitation_probability_max && data.daily.precipitation_probability_max.length > 0)
          ? Math.round(data.daily.precipitation_probability_max[0]) : null;
        var sumStr = (pSum > 0 ? pSum.toFixed(1).replace('.', ',') : '0') + ' mm';
        precipText = pProb !== null ? (sumStr + ' (' + pProb + '%)') : sumStr;
      }
      document.getElementById('weather-precip').textContent = precipText;
      document.getElementById('weather-wind').textContent = Math.round(cur.wind_speed_10m) + ' km/h';

      var now = new Date();
      document.getElementById('weather-updated').textContent =
        padZero(now.getHours()) + ':' + padZero(now.getMinutes());

      renderHourly(data.hourly, cur.time);
      renderForecast(data.daily);
    }, function () {
      document.getElementById('weather-updated').textContent = 'Frissítési hiba';
    });
  }

  function renderHourly(hourly, currentIsoTime) {
    var container = document.getElementById('hourly-strip');
    if (!container) return;
    if (!hourly || !hourly.time || !hourly.temperature_2m || !hourly.weather_code) {
      container.innerHTML = '';
      return;
    }

    var startIdx = 0;
    if (currentIsoTime) {
      var curHourPrefix = currentIsoTime.substring(0, 13);
      for (var i = 0; i < hourly.time.length; i++) {
        if (hourly.time[i].substring(0, 13) > curHourPrefix) {
          startIdx = i;
          break;
        }
      }
    }

    var count = Math.min(6, hourly.time.length - startIdx);
    var html = '';
    for (var j = 0; j < count; j++) {
      var idx = startIdx + j;
      var hourStr = hourly.time[idx].substring(11, 16);
      var isNight = hourly.is_day ? (hourly.is_day[idx] === 0) : false;
      var info = getWeatherInfo(hourly.weather_code[idx], isNight);
      var temp = Math.round(hourly.temperature_2m[idx]);

      html += '<div class="hourly-item">' +
        '<div class="hourly-time">' + hourStr + '</div>' +
        '<div class="hourly-icon">' + getWeatherSvg(info.icon, 'hr' + j) + '</div>' +
        '<div class="hourly-temp">' + temp + '°</div>' +
      '</div>';
    }
    container.innerHTML = html;
  }

  function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function renderForecast(daily) {
    var container = document.getElementById('forecast-list');
    if (!daily || !daily.time) {
      container.innerHTML = '<div class="muted-meta">Nincs előrejelzés</div>';
      return;
    }

    var count = Math.min(4, daily.time.length);
    var globalMin = 999;
    var globalMax = -999;
    var i;
    for (i = 0; i < count; i++) {
      if (daily.temperature_2m_min[i] < globalMin) globalMin = daily.temperature_2m_min[i];
      if (daily.temperature_2m_max[i] > globalMax) globalMax = daily.temperature_2m_max[i];
    }
    var range = Math.max(1, globalMax - globalMin);

    var html = '';
    for (i = 0; i < count; i++) {
      var dateParts = daily.time[i].split('-');
      var d = new Date(parseInt(dateParts[0], 10), parseInt(dateParts[1], 10) - 1, parseInt(dateParts[2], 10));
      var dayLabel = i === 0 ? 'Ma' : (i === 1 ? 'Holnap' : capitalize(DAYS_HU[d.getDay()]));
      var info = getWeatherInfo(daily.weather_code[i], false);
      var maxT = Math.round(daily.temperature_2m_max[i]);
      var minT = Math.round(daily.temperature_2m_min[i]);

      var leftPct = Math.round(((daily.temperature_2m_min[i] - globalMin) / range) * 60);
      var widthPct = Math.max(30, Math.round(((daily.temperature_2m_max[i] - daily.temperature_2m_min[i]) / range) * 100));
      if (leftPct + widthPct > 100) widthPct = 100 - leftPct;

      html += '<div class="forecast-col">' +
        '<div class="forecast-day">' + dayLabel + '</div>' +
        '<div class="forecast-icon">' + getWeatherSvg(info.icon, 'f' + i) + '</div>' +
        '<div class="forecast-bar-track">' +
          '<div class="forecast-bar-fill" style="margin-left:' + leftPct + '%;width:' + widthPct + '%;"></div>' +
        '</div>' +
        '<div class="forecast-temps">' + maxT + '°<span class="temp-sep">/</span><span class="temp-min">' + minT + '°</span></div>' +
      '</div>';
    }
    container.innerHTML = html;
  }

  // --- Hírek (RSS -> JSON) ---
  function fetchAllNews() {
    var statusEl = document.getElementById('news-status');
    statusEl.textContent = 'Hírek frissítése...';

    var collected = [];
    var completed = 0;
    var failed = 0;

    for (var i = 0; i < RSS_FEEDS.length; i++) {
      (function (feed) {
        var apiUrl = 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(feed.url);
        httpGetJson(apiUrl, function (data) {
          if (data && data.status === 'ok' && data.items) {
            for (var j = 0; j < data.items.length; j++) {
              var item = data.items[j];
              var pubDateMs = item.pubDate ? Date.parse(item.pubDate.replace(' ', 'T') + 'Z') : 0;
              if (isNaN(pubDateMs)) pubDateMs = 0;
              collected.push({
                sourceId: feed.id,
                sourceName: feed.name,
                badgeClass: feed.badgeClass,
                title: stripHtml(item.title),
                summary: stripHtml(item.description || item.content),
                link: item.link || '#',
                pubDate: item.pubDate || '',
                timestamp: pubDateMs
              });
            }
          } else {
            failed++;
          }
          onFeedDone();
        }, function () {
          failed++;
          onFeedDone();
        });
      })(RSS_FEEDS[i]);
    }

    function onFeedDone() {
      completed++;
      if (completed === RSS_FEEDS.length) {
        if (collected.length > 0) {
          collected.sort(function (a, b) {
            return b.timestamp - a.timestamp;
          });
          allArticles = collected;
          var now = new Date();
          statusEl.textContent = 'Frissítve: ' +
            padZero(now.getHours()) + ':' + padZero(now.getMinutes()) +
            (failed > 0 ? ' (részleges)' : '');
          renderNews();
        } else {
          statusEl.textContent = 'Nem sikerült betölteni a híreket.';
          if (allArticles.length === 0) {
            document.getElementById('news-list').innerHTML =
              '<div class="news-empty">Hálózati hiba vagy átmeneti korlátozás. Próbáld meg később a frissítés gombbal.</div>';
          }
        }
      }
    }
  }

  function formatNewsTime(timestamp, rawStr) {
    if (!timestamp) return rawStr || '';
    var d = new Date(timestamp);
    if (isNaN(d.getTime())) return rawStr || '';
    return padZero(d.getHours()) + ':' + padZero(d.getMinutes());
  }

  function renderNews() {
    var listEl = document.getElementById('news-list');

    if (allArticles.length === 0) {
      listEl.innerHTML = '<div class="news-empty">Nincs megjeleníthető hír.</div>';
      return;
    }

    var limit = Math.min(25, allArticles.length);
    var html = '';
    for (var j = 0; j < limit; j++) {
      var art = allArticles[j];
      var itemClass = j === 0 ? 'news-featured' : 'news-item';
      var excerptLen = j === 0 ? 150 : 105;
      html += '<div class="' + itemClass + '" data-idx="' + j + '">' +
        '<div class="news-item-top">' +
          '<span class="source-badge ' + art.badgeClass + '">' + art.sourceName + '</span>' +
          '<span class="news-time">' + formatNewsTime(art.timestamp, art.pubDate) + '</span>' +
        '</div>' +
        '<div class="news-title">' + escapeHtml(art.title) + '</div>' +
        '<div class="news-excerpt">' + escapeHtml(truncate(art.summary, excerptLen)) + '</div>' +
      '</div>';
    }
    listEl.innerHTML = html;

    var nodes = listEl.children;
    for (var k = 0; k < nodes.length; k++) {
      nodes[k].onclick = (function (article) {
        return function () {
          openArticleModal(article);
        };
      })(allArticles[k]);
    }
  }

  // --- Modális ablakok ---
  function openCityModal() {
    renderSavedCitiesModal();
    document.getElementById('city-modal').className = 'modal';
    document.getElementById('city-search-results').innerHTML = '';
    document.getElementById('city-search-input').value = '';
  }

  function closeCityModal() {
    document.getElementById('city-modal').className = 'modal hidden';
  }

  function openArticleModal(article) {
    var badge = document.getElementById('article-source-badge');
    badge.textContent = article.sourceName;
    badge.className = 'source-badge ' + article.badgeClass;

    document.getElementById('article-title').textContent = article.title;
    document.getElementById('article-meta').textContent = formatNewsTime(article.timestamp, article.pubDate);
    document.getElementById('article-summary').textContent = article.summary || 'Nincs előnézeti szöveg.';
    document.getElementById('article-link').href = article.link;
    document.getElementById('article-modal').className = 'modal';
  }

  function closeArticleModal() {
    document.getElementById('article-modal').className = 'modal hidden';
  }

  function searchCity(query) {
    var resultsEl = document.getElementById('city-search-results');
    if (!query || query.length < 2) {
      resultsEl.innerHTML = '<div class="muted-meta">Írj be legalább 2 betűt!</div>';
      return;
    }
    resultsEl.innerHTML = '<div class="muted-meta">Keresés...</div>';

    var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(query) + '&count=5&language=hu&format=json';

    httpGetJson(url, function (data) {
      if (!data || !data.results || data.results.length === 0) {
        resultsEl.innerHTML = '<div class="muted-meta">Nem található ilyen város.</div>';
        return;
      }
      var html = '';
      for (var i = 0; i < data.results.length; i++) {
        var r = data.results[i];
        var label = r.name + (r.country ? ' (' + r.country + ')' : '');
        html += '<div class="search-result-item" data-idx="' + i + '">' +
          '<span>' + escapeHtml(label) + '</span>' +
          '<span class="pin-add-tag">+ Rögzítés</span>' +
        '</div>';
      }
      resultsEl.innerHTML = html;

      var nodes = resultsEl.getElementsByClassName('search-result-item');
      for (var j = 0; j < nodes.length; j++) {
        nodes[j].onclick = (function (res) {
          return function () {
            addAndSelectCity({ name: res.name, lat: res.latitude, lon: res.longitude });
            closeCityModal();
          };
        })(data.results[j]);
      }
    }, function () {
      resultsEl.innerHTML = '<div class="muted-meta">Hiba a keresés közben.</div>';
    });
  }

  // --- Oldalra húzás (Swipe) a rögzített városok között ---
  function bindCitySwipe(el) {
    if (!el) return;
    var startX = 0;
    var startY = 0;
    var tracking = false;

    el.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }, false);

    el.addEventListener('touchend', function (e) {
      if (!tracking || !e.changedTouches || e.changedTouches.length !== 1) return;
      tracking = false;
      var dx = e.changedTouches[0].clientX - startX;
      var dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2 && savedCities.length > 1) {
        if (dx < 0) {
          selectCityByIndex(activeCityIdx + 1);
        } else {
          selectCityByIndex(activeCityIdx - 1);
        }
      }
    }, false);
  }

  // --- Eseménykezelők ---
  function initEvents() {
    bindCitySwipe(document.getElementById('weather-card'));
    bindCitySwipe(document.getElementById('forecast-card'));

    document.getElementById('bg-btn').onclick = function () {
      nextCityPhoto();
    };

    document.getElementById('refresh-btn').onclick = function () {
      fetchWeather();
      fetchPortfolio();
      fetchAllNews();
    };

    // Portfólió modal
    document.getElementById('portfolio-card').onclick = openPortfolioModal;
    document.getElementById('portfolio-modal-close').onclick = closePortfolioModal;
    document.getElementById('portfolio-modal-backdrop').onclick = closePortfolioModal;

    document.getElementById('dim-btn').onclick = function () {
      isDimmed = !isDimmed;
      document.body.className = isDimmed ? 'dimmed' : '';
    };

    document.getElementById('city-btn').onclick = openCityModal;
    document.getElementById('city-modal-close').onclick = closeCityModal;
    document.getElementById('city-modal-backdrop').onclick = closeCityModal;

    document.getElementById('city-search-form').onsubmit = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      var q = document.getElementById('city-search-input').value;
      searchCity(q);
      return false;
    };

    document.getElementById('article-modal-close').onclick = closeArticleModal;
    document.getElementById('article-modal-backdrop').onclick = closeArticleModal;
  }

  // --- Indítás ---
  updateClock();
  setInterval(updateClock, 1000);

  initEvents();
  renderCityDots();
  loadCityBackgrounds(currentCity.name);
  fetchWeather();
  fetchPortfolio();
  fetchAllNews();

  setInterval(nextCityPhoto, 3 * 60 * 1000);
  setInterval(fetchWeather, 20 * 60 * 1000);
  setInterval(fetchPortfolio, 60 * 60 * 1000);
  setInterval(fetchAllNews, 60 * 60 * 1000);
})();
