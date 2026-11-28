(function () {
  'use strict';

  // --- Konfiguráció ---
  var DEFAULT_CITY = {
    name: 'Budapest',
    lat: 47.4979,
    lon: 19.0402
  };

  var RSS_FEEDS = [
    { id: 'telex', name: 'Telex', badgeClass: 'badge-telex', url: 'https://telex.hu/rss' },
    { id: '24hu', name: '24.hu', badgeClass: 'badge-24hu', url: 'https://24.hu/feed/' },
    { id: 'hvg', name: 'HVG', badgeClass: 'badge-hvg', url: 'https://hvg.hu/rss' }
  ];

  var MONTHS_HU = [
    'január', 'február', 'március', 'április', 'május', 'június',
    'július', 'augusztus', 'szeptember', 'október', 'november', 'december'
  ];

  var DAYS_HU = [
    'vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'
  ];

  var SHORT_DAYS_HU = ['Vas', 'Hét', 'Ke', 'Sze', 'Csü', 'Pén', 'Szo'];

  // --- Állapot ---
  var currentCity = loadCity();
  var activeSource = 'all';
  var allArticles = [];
  var isDimmed = false;

  // --- Segédfüggvények ---
  function padZero(num) {
    return num < 10 ? '0' + num : '' + num;
  }

  function loadCity() {
    try {
      var saved = localStorage.getItem('ipad_station_city');
      if (saved) {
        var parsed = JSON.parse(saved);
        if (parsed && parsed.name && typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
          return parsed;
        }
      }
    } catch (e) {}
    return DEFAULT_CITY;
  }

  function saveCity(city) {
    currentCity = city;
    try {
      localStorage.setItem('ipad_station_city', JSON.stringify(city));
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

  // --- Óra és Dátum ---
  function updateClock() {
    var now = new Date();
    var hours = padZero(now.getHours());
    var mins = padZero(now.getMinutes());
    var secs = padZero(now.getSeconds());

    var year = now.getFullYear();
    var month = MONTHS_HU[now.getMonth()];
    var day = now.getDate();
    var weekday = DAYS_HU[now.getDay()];

    document.getElementById('clock-time').textContent = hours + ':' + mins;
    document.getElementById('clock-seconds').textContent = secs;
    document.getElementById('clock-date').textContent = year + '. ' + month + ' ' + day + '., ' + weekday;
  }

  // --- Időjárás leírások és SVG ikonok (WMO kódok) ---
  function getWeatherInfo(code) {
    if (code === 0) return { text: 'Derült ég', icon: 'sun' };
    if (code === 1 || code === 2) return { text: 'Gyengén felhős', icon: 'partly' };
    if (code === 3) return { text: 'Borult', icon: 'cloud' };
    if (code === 45 || code === 48) return { text: 'Ködös', icon: 'fog' };
    if (code >= 51 && code <= 57) return { text: 'Szitálás', icon: 'rain' };
    if (code >= 61 && code <= 67) return { text: 'Eső', icon: 'rain' };
    if (code >= 71 && code <= 77) return { text: 'Havazás', icon: 'snow' };
    if (code >= 80 && code <= 82) return { text: 'Zápor', icon: 'rain' };
    if (code >= 85 && code <= 86) return { text: 'Hózápor', icon: 'snow' };
    if (code >= 95) return { text: 'Zivatar', icon: 'storm' };
    return { text: 'Változó', icon: 'partly' };
  }

  function getWeatherSvg(type) {
    if (type === 'sun') {
      return '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="14" fill="#f7b731"/><g stroke="#f7b731" stroke-width="4" stroke-linecap="round"><line x1="32" y1="6" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="58"/><line x1="6" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="58" y2="32"/><line x1="13.6" y1="13.6" x2="17.9" y2="17.9"/><line x1="46.1" y1="46.1" x2="50.4" y2="50.4"/><line x1="13.6" y1="50.4" x2="17.9" y2="46.1"/><line x1="46.1" y1="17.9" x2="50.4" y2="13.6"/></g></svg>';
    }
    if (type === 'partly') {
      return '<svg viewBox="0 0 64 64"><circle cx="24" cy="24" r="10" fill="#f7b731"/><path d="M22 46h24a10 10 0 0 0 1-20 14 14 0 0 0-27-3 11 11 0 0 0 2 23z" fill="#cdd9e5"/></svg>';
    }
    if (type === 'cloud') {
      return '<svg viewBox="0 0 64 64"><path d="M18 46h28a11 11 0 0 0 2-21.8A15 15 0 0 0 19 20a13 13 0 0 0-1 26z" fill="#9ba3b0"/></svg>';
    }
    if (type === 'fog') {
      return '<svg viewBox="0 0 64 64"><path d="M18 36h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 13a12 12 0 0 0-2 23z" fill="#8b949e"/><line x1="14" y1="44" x2="50" y2="44" stroke="#7d8590" stroke-width="4" stroke-linecap="round"/><line x1="18" y1="52" x2="46" y2="52" stroke="#7d8590" stroke-width="4" stroke-linecap="round"/></svg>';
    }
    if (type === 'rain') {
      return '<svg viewBox="0 0 64 64"><path d="M18 38h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 15a12 12 0 0 0-2 23z" fill="#8b949e"/><line x1="22" y1="44" x2="19" y2="54" stroke="#58a6ff" stroke-width="4" stroke-linecap="round"/><line x1="33" y1="44" x2="30" y2="54" stroke="#58a6ff" stroke-width="4" stroke-linecap="round"/><line x1="44" y1="44" x2="41" y2="54" stroke="#58a6ff" stroke-width="4" stroke-linecap="round"/></svg>';
    }
    if (type === 'snow') {
      return '<svg viewBox="0 0 64 64"><path d="M18 38h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 15a12 12 0 0 0-2 23z" fill="#9ba3b0"/><circle cx="22" cy="48" r="3" fill="#ffffff"/><circle cx="32" cy="52" r="3" fill="#ffffff"/><circle cx="42" cy="48" r="3" fill="#ffffff"/></svg>';
    }
    if (type === 'storm') {
      return '<svg viewBox="0 0 64 64"><path d="M18 38h28a10 10 0 0 0 2-19.8A14 14 0 0 0 20 15a12 12 0 0 0-2 23z" fill="#7d8590"/><polygon points="34,38 25,50 32,50 28,60 41,46 34,46" fill="#f7b731"/></svg>';
    }
    return '';
  }

  function fetchWeather() {
    document.getElementById('city-name').textContent = currentCity.name;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' +
      encodeURIComponent(currentCity.lat) +
      '&longitude=' + encodeURIComponent(currentCity.lon) +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
      '&timezone=auto&forecast_days=5';

    httpGetJson(url, function (data) {
      if (!data || !data.current) return;
      var cur = data.current;
      var info = getWeatherInfo(cur.weather_code);

      document.getElementById('weather-temp').textContent = Math.round(cur.temperature_2m) + '°';
      document.getElementById('weather-desc').textContent = info.text;
      document.getElementById('weather-icon').innerHTML = getWeatherSvg(info.icon);
      document.getElementById('weather-feels').textContent = Math.round(cur.apparent_temperature) + '°';
      document.getElementById('weather-humidity').textContent = Math.round(cur.relative_humidity_2m) + '%';
      document.getElementById('weather-wind').textContent = Math.round(cur.wind_speed_10m) + ' km/h';

      var now = new Date();
      document.getElementById('weather-updated').textContent =
        'Frissítve: ' + padZero(now.getHours()) + ':' + padZero(now.getMinutes());

      renderForecast(data.daily);
    }, function () {
      document.getElementById('weather-updated').textContent = 'Hiba a frissítésnél';
    });
  }

  function renderForecast(daily) {
    var container = document.getElementById('forecast-list');
    if (!daily || !daily.time) {
      container.innerHTML = '<div class="muted-small">Nincs előrejelzés</div>';
      return;
    }

    var html = '';
    // Ma + következő 3 nap (összesen 4 sor, hogy kényelmesen elférjen)
    var count = Math.min(4, daily.time.length);
    for (var i = 0; i < count; i++) {
      var dateParts = daily.time[i].split('-');
      var d = new Date(parseInt(dateParts[0], 10), parseInt(dateParts[1], 10) - 1, parseInt(dateParts[2], 10));
      var dayLabel = i === 0 ? 'Ma' : (i === 1 ? 'Holnap' : SHORT_DAYS_HU[d.getDay()]);
      var info = getWeatherInfo(daily.weather_code[i]);
      var maxT = Math.round(daily.temperature_2m_max[i]);
      var minT = Math.round(daily.temperature_2m_min[i]);

      html += '<div class="forecast-row">' +
        '<div class="forecast-day">' + dayLabel + '</div>' +
        '<div class="forecast-icon">' + getWeatherSvg(info.icon) + '</div>' +
        '<div class="forecast-temps"><span class="temp-max">' + maxT + '°</span><span class="temp-min">' + minT + '°</span></div>' +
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
          statusEl.textContent = 'Utolsó frissítés: ' + padZero(now.getHours()) + ':' + padZero(now.getMinutes()) +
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
    var filtered = [];

    for (var i = 0; i < allArticles.length; i++) {
      if (activeSource === 'all' || allArticles[i].sourceId === activeSource) {
        filtered.push(allArticles[i]);
      }
    }

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="news-empty">Nincs megjeleníthető hír ebben a kategóriában.</div>';
      return;
    }

    var limit = Math.min(30, filtered.length);
    var html = '';
    for (var j = 0; j < limit; j++) {
      var art = filtered[j];
      html += '<div class="news-item" data-index="' + j + '">' +
        '<div class="news-item-top">' +
          '<span class="source-badge ' + art.badgeClass + '">' + art.sourceName + '</span>' +
          '<span class="news-time">' + formatNewsTime(art.timestamp, art.pubDate) + '</span>' +
        '</div>' +
        '<div class="news-title">' + escapeHtml(art.title) + '</div>' +
        '<div class="news-excerpt">' + escapeHtml(truncate(art.summary, 130)) + '</div>' +
      '</div>';
    }
    listEl.innerHTML = html;

    // Kattintás kezelése a cikkekre
    var items = listEl.getElementsByClassName('news-item');
    for (var k = 0; k < items.length; k++) {
      items[k].onclick = (function (article) {
        return function () {
          openArticleModal(article);
        };
      })(filtered[k]);
    }
  }

  // --- Modális ablakok ---
  function openCityModal() {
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
      resultsEl.innerHTML = '<div class="muted-small">Írj be legalább 2 betűt!</div>';
      return;
    }
    resultsEl.innerHTML = '<div class="muted-small">Keresés...</div>';

    var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(query) + '&count=5&language=hu&format=json';

    httpGetJson(url, function (data) {
      if (!data || !data.results || data.results.length === 0) {
        resultsEl.innerHTML = '<div class="muted-small">Nem található ilyen város.</div>';
        return;
      }
      var html = '';
      for (var i = 0; i < data.results.length; i++) {
        var r = data.results[i];
        var label = r.name + (r.country ? ' (' + r.country + ')' : '');
        html += '<div class="search-result-item" data-idx="' + i + '">' + escapeHtml(label) + '</div>';
      }
      resultsEl.innerHTML = html;

      var nodes = resultsEl.getElementsByClassName('search-result-item');
      for (var j = 0; j < nodes.length; j++) {
        nodes[j].onclick = (function (res) {
          return function () {
            saveCity({ name: res.name, lat: res.latitude, lon: res.longitude });
            closeCityModal();
            fetchWeather();
          };
        })(data.results[j]);
      }
    }, function () {
      resultsEl.innerHTML = '<div class="muted-small">Hiba a keresés közben.</div>';
    });
  }

  // --- Eseménykezelők bekötése ---
  function initEvents() {
    // Hírforrás fülek
    var tabs = document.getElementById('news-tabs').getElementsByClassName('tab-btn');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].onclick = function () {
        for (var j = 0; j < tabs.length; j++) {
          tabs[j].className = 'tab-btn';
        }
        this.className = 'tab-btn active';
        activeSource = this.getAttribute('data-source');
        renderNews();
      };
    }

    // Frissítés gomb
    document.getElementById('refresh-btn').onclick = function () {
      fetchWeather();
      fetchAllNews();
    };

    // Éjszakai sötétítés gomb
    document.getElementById('dim-btn').onclick = function () {
      isDimmed = !isDimmed;
      document.body.className = isDimmed ? 'dimmed' : '';
    };

    // Város modal
    document.getElementById('city-btn').onclick = openCityModal;
    document.getElementById('city-modal-close').onclick = closeCityModal;
    document.getElementById('city-modal-backdrop').onclick = closeCityModal;

    var quickBtns = document.getElementsByClassName('quick-city-btn');
    for (var k = 0; k < quickBtns.length; k++) {
      quickBtns[k].onclick = function () {
        saveCity({
          name: this.getAttribute('data-name'),
          lat: parseFloat(this.getAttribute('data-lat')),
          lon: parseFloat(this.getAttribute('data-lon'))
        });
        closeCityModal();
        fetchWeather();
      };
    }

    document.getElementById('city-search-form').onsubmit = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      var q = document.getElementById('city-search-input').value;
      searchCity(q);
      return false;
    };

    // Cikk modal
    document.getElementById('article-modal-close').onclick = closeArticleModal;
    document.getElementById('article-modal-backdrop').onclick = closeArticleModal;
  }

  // --- Indítás ---
  updateClock();
  setInterval(updateClock, 1000);

  initEvents();
  fetchWeather();
  fetchAllNews();

  // Automatikus frissítés: időjárás 20 percenként, hírek 15 percenként
  setInterval(fetchWeather, 20 * 60 * 1000);
  setInterval(fetchAllNews, 15 * 60 * 1000);
})();
