(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var DATA_URL = '../data/New_Year_Resolutions.csv';
  var categoriesHost = document.getElementById('category-chart');
  var regionHost = document.getElementById('region-chart');
  var timelineHost = document.getElementById('timeline-chart');
  var status = document.getElementById('load-status');
  var regionFilter = document.getElementById('region-filter');
  var genderFilter = document.getElementById('gender-filter');
  var rows = [];
  var selectedCategory = null;
  var regions = ['Midwest', 'Northeast', 'South', 'West'];
  var genders = ['female', 'male'];

  function svg(tag, attrs, parent, text) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    if (text !== undefined) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }

  function parseCSV(input) {
    var records = [], record = [], field = '', quoted = false;
    for (var i = 0; i < input.length; i++) {
      var char = input[i];
      if (quoted) {
        if (char === '"' && input[i + 1] === '"') { field += '"'; i++; }
        else if (char === '"') quoted = false;
        else field += char;
      } else if (char === '"' && field.length === 0) quoted = true;
      else if (char === ',') { record.push(field); field = ''; }
      else if (char === '\n' || char === '\r') {
        if (char === '\r' && input[i + 1] === '\n') i++;
        record.push(field);
        if (record.some(function (value) { return value !== ''; })) records.push(record);
        record = []; field = '';
      } else field += char;
    }
    if (field !== '' || record.length) { record.push(field); records.push(record); }
    if (!records.length) throw new Error('The CSV file is empty.');
    var headers = records.shift().map(function (header) { return header.replace(/^\uFEFF/, '').trim(); });
    return records.map(function (values) {
      var item = {};
      headers.forEach(function (header, index) { item[header] = values[index] || ''; });
      return item;
    });
  }

  function parseDate(value) {
    var match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    if (!match) return null;
    var date = new Date(Number(match[3]), Number(match[1]) - 1, Number(match[2]));
    return date.getFullYear() === Number(match[3]) &&
      date.getMonth() === Number(match[1]) - 1 &&
      date.getDate() === Number(match[2]) ? date : null;
  }

  function countBy(items, keyFn) {
    return items.reduce(function (counts, item) {
      var key = keyFn(item);
      if (key) counts[key] = (counts[key] || 0) + 1;
      return counts;
    }, {});
  }

  function sortedEntries(counts) {
    return Object.keys(counts).map(function (key) { return [key, counts[key]]; })
      .sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); });
  }

  function filteredRows() {
    return rows.filter(function (row) {
      return (regionFilter.value === 'all' || row.tweet_region === regionFilter.value) &&
        (genderFilter.value === 'all' || row.gender === genderFilter.value);
    });
  }

  function populateFilters() {
    regions.forEach(function (region) {
      var option = document.createElement('option');
      option.value = region;
      option.textContent = region;
      regionFilter.appendChild(option);
    });
    genders.forEach(function (gender) {
      var option = document.createElement('option');
      option.value = gender;
      option.textContent = gender.charAt(0).toUpperCase() + gender.slice(1);
      genderFilter.appendChild(option);
    });
    regionFilter.addEventListener('change', render);
    genderFilter.addEventListener('change', render);
    document.getElementById('reset-filter').addEventListener('click', function () {
      regionFilter.value = 'all';
      genderFilter.value = 'all';
      selectedCategory = null;
      render();
    });
  }

  function render() {
    var data = filteredRows();
    if (!data.length) {
      status.textContent = 'No posts match these filters. Reset the filters to see the full dataset.';
      return;
    }
    status.textContent = '';
    var categoryCounts = countBy(data, function (row) { return row.resolution_category; });
    var ranked = sortedEntries(categoryCounts);
    if (!categoryCounts[selectedCategory]) selectedCategory = ranked[0][0];
    renderStats(data, ranked);
    renderCategories(ranked, data.length);
    renderStory(data, categoryCounts, ranked);
    renderRegions(data);
    renderStates(data);
    renderTimeline(data);
  }

  function renderStats(data, ranked) {
    var byDate = countBy(data, function (row) { return row.parsedDate && row.dateKey; });
    var busiest = sortedEntries(byDate)[0];
    var stateCount = Object.keys(countBy(data, function (row) { return row.tweet_state; })).length;
    var leaderShare = Math.round(ranked[0][1] / data.length * 100);
    document.getElementById('stat-total').textContent = data.length.toLocaleString('en-US');
    document.getElementById('stat-category').textContent = ranked[0][0];
    document.getElementById('stat-category-note').textContent = leaderShare + '% of filtered posts';
    document.getElementById('stat-date').textContent = busiest ? shortDate(busiest[0]) : '—';
    document.getElementById('stat-date-note').textContent = busiest ? busiest[1].toLocaleString('en-US') + ' posts' : 'No dates available';
    document.getElementById('stat-states').textContent = stateCount.toLocaleString('en-US');
  }

  function renderCategories(ranked, total) {
    categoriesHost.textContent = '';
    var height = ranked.length * 25 + 4;
    var chart = svg('svg', { viewBox: '0 0 700 ' + height, role: 'img', 'aria-label': 'Resolution categories ranked by number of posts' }, categoriesHost);
    var max = ranked[0][1];
    ranked.forEach(function (entry, index) {
      var category = entry[0], count = entry[1], y = index * 25 + 1;
      var group = svg('g', {
        class: 'category-row' + (category === selectedCategory ? ' is-selected' : ''),
        tabindex: '0', role: 'button', 'aria-pressed': category === selectedCategory ? 'true' : 'false',
        'aria-label': category + ', ' + count.toLocaleString('en-US') + ' posts, ' + Math.round(count / total * 100) + ' percent. Show an example.'
      }, chart);
      svg('rect', { class: 'row-bg', x: 0, y: y, width: 700, height: 23 }, group);
      svg('text', { class: 'label', x: 0, y: y + 15 }, group, category);
      svg('rect', { class: 'track', x: 265, y: y + 5, width: 365, height: 12 }, group);
      svg('rect', { class: 'bar', x: 265, y: y + 5, width: Math.max(2, 365 * count / max), height: 12 }, group);
      svg('text', { class: 'count', x: 694, y: y + 15, 'text-anchor': 'end' }, group, count.toLocaleString('en-US'));
      group.addEventListener('click', function () { selectedCategory = category; render(); });
      group.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectedCategory = category; render(); }
      });
    });
  }

  function renderStory(data, categoryCounts, ranked) {
    var category = selectedCategory;
    var subset = data.filter(function (row) { return row.resolution_category === category; });
    var byGender = sortedEntries(countBy(subset, function (row) { return row.gender; }));
    var byRegion = sortedEntries(countBy(subset, function (row) { return row.tweet_region; }));
    var example = subset.filter(function (row) { return row.text.trim(); })
      .sort(function (a, b) { return (b.retweets || -1) - (a.retweets || -1); })[0];
    var isTop = ranked[0][0] === category;
    var share = Math.round(categoryCounts[category] / data.length * 100);
    document.getElementById('story-index').textContent = String(ranked.findIndex(function (entry) { return entry[0] === category; }) + 1).padStart(2, '0');
    document.getElementById('story-kicker').textContent = isTop ? 'THE BIGGEST CATEGORY' : 'SELECTED RESOLUTION';
    document.getElementById('story-title').textContent = category + '.';
    document.getElementById('story-copy').textContent = categoryCounts[category].toLocaleString('en-US') +
      ' posts · ' + share + '% of the filtered conversation.' +
      (byGender.length ? ' Most posts are tagged ' + byGender[0][0] + '.' : '') +
      (byRegion.length ? ' The most represented region is ' + byRegion[0][0] + '.' : '');
    document.getElementById('story-quote').textContent = example ? '“' + example.text.trim() + '”' : 'No text is available for this category.';
    document.getElementById('story-source').textContent = example ? 'AN EXAMPLE POST' + (example.tweet_date ? ' · ' + shortDate(example.dateKey) : '') : '';
  }

  function renderRegions(data) {
    regionHost.textContent = '';
    var counts = countBy(data, function (row) { return row.tweet_region; });
    var ranked = sortedEntries(counts);
    var chart = svg('svg', { viewBox: '0 0 520 ' + (ranked.length * 31 + 1), role: 'img', 'aria-label': 'Posts by region' }, regionHost);
    var max = ranked.length ? ranked[0][1] : 1;
    ranked.forEach(function (entry, index) {
      var y = index * 31 + 2;
      var group = svg('g', { class: 'region-row' }, chart);
      svg('text', { class: 'region-label', x: 0, y: y + 14 }, group, entry[0]);
      svg('rect', { class: 'region-track', x: 92, y: y + 4, width: 300, height: 12 }, group);
      svg('rect', { class: 'region-bar', x: 92, y: y + 4, width: Math.max(2, 300 * entry[1] / max), height: 12 }, group);
      svg('text', { class: 'region-count', x: 515, y: y + 14, 'text-anchor': 'end' }, group, entry[1].toLocaleString('en-US'));
    });
  }

  function renderStates(data) {
    var ranked = sortedEntries(countBy(data, function (row) { return row.tweet_state; })).slice(0, 6);
    var host = document.getElementById('state-list');
    host.textContent = '';
    ranked.forEach(function (entry) {
      var item = document.createElement('span');
      item.className = 'state-item';
      var name = document.createElement('span');
      name.textContent = entry[0];
      var count = document.createElement('strong');
      count.textContent = entry[1].toLocaleString('en-US');
      item.appendChild(name);
      item.appendChild(count);
      host.appendChild(item);
    });
  }

  function renderTimeline(data) {
    timelineHost.textContent = '';
    var counts = countBy(data, function (row) { return row.dateKey; });
    var entries = Object.keys(counts).sort();
    if (!entries.length) return;
    var width = 900, height = 145, left = 35, right = 18, top = 14, bottom = 34;
    var max = Math.max.apply(null, entries.map(function (key) { return counts[key]; }));
    var x = function (index) { return left + index * (width - left - right) / Math.max(1, entries.length - 1); };
    var y = function (key) { return top + (max - counts[key]) * (height - top - bottom) / Math.max(1, max); };
    var chart = svg('svg', { viewBox: '0 0 ' + width + ' ' + height, role: 'img',
      'aria-label': 'Daily post volume: ' + entries.map(function (key) { return shortDate(key) + ', ' + counts[key]; }).join('; ') }, timelineHost);
    [0, .5, 1].forEach(function (part) {
      var gy = top + part * (height - top - bottom);
      svg('line', { class: 'timeline-grid', x1: left, x2: width - right, y1: gy, y2: gy }, chart);
    });
    var points = entries.map(function (key, index) { return x(index) + ',' + y(key); }).join(' ');
    var area = 'M' + x(0) + ',' + (height - bottom) + ' L' + points.replace(/ /g, ' L') + ' L' + x(entries.length - 1) + ',' + (height - bottom) + ' Z';
    svg('path', { class: 'timeline-area', d: area }, chart);
    svg('polyline', { class: 'timeline-line', points: points }, chart);
    entries.forEach(function (key, index) {
      var px = x(index), py = y(key);
      var point = svg('circle', { class: 'timeline-point', cx: px, cy: py, r: 3 }, chart);
      svg('title', {}, point, shortDate(key) + ': ' + counts[key].toLocaleString('en-US') + ' posts');
      if (index % 2 === 0 || index === entries.length - 1) {
        svg('text', { class: 'timeline-date', x: px, y: height - 12, 'text-anchor': 'middle' }, chart, shortDate(key));
      }
      if (index === 0 || index === entries.length - 1 || counts[key] === max) {
        svg('text', { class: 'timeline-value', x: px, y: Math.max(9, py - 8), 'text-anchor': 'middle' }, chart, counts[key].toLocaleString('en-US'));
      }
    });
  }

  function shortDate(key) {
    var parts = key.split('-');
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return names[month - 1] + ' ' + day;
  }

  fetch(DATA_URL).then(function (response) {
    if (!response.ok) throw new Error('Could not load the CSV (' + response.status + ').');
    return response.text();
  }).then(function (csv) {
    rows = parseCSV(csv).map(function (row) {
      var date = parseDate(row.tweet_date);
      row.parsedDate = date;
      row.dateKey = date ? date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0') : '';
      var retweets = row.retweet_count.replace(/,/g, '').trim();
      row.retweets = retweets && Number.isFinite(Number(retweets)) ? Number(retweets) : null;
      return row;
    }).filter(function (row) { return row.resolution_category && row.gender && row.tweet_region; });
    if (!rows.length) throw new Error('The CSV loaded, but no valid resolution records were found.');
    populateFilters();
    render();
  }).catch(function (error) {
    console.error('Unable to build the Week 50 dashboard:', error);
    status.textContent = 'Could not load the resolution data. Open this page from a local web server and confirm data/New_Year_Resolutions.csv is present.';
  });
})();
