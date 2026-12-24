import { cities } from './data.js';
import { forecast, showWeather } from './weather.js';
import { nearby } from './data.js';
import { storageKey } from './data.js';

const input = document.querySelector('#city');
const options = document.querySelector('#options');
const hint = document.querySelector('#hint');
const list = document.querySelector('#cities');
const place = document.querySelector('#place');
const message = document.querySelector('#message');
let places = [];
let active = '';
const reports = new Map();
const refresh = document.querySelector('#refresh');
const remove = document.querySelector('#remove');
const warning = document.querySelector('#storage');

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ places, active }));
    warning.textContent = '';
  } catch (error) {
    console.warn('Сохранение городов', error);
    warning.textContent = 'Города останутся только в этой вкладке. Браузер запретил запись.';
  }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved === null) return;
    if (!Array.isArray(saved.places)) throw new Error('Нет списка городов');
    for (const item of saved.places) {
      const known = cities.find(city => city.name === item?.name);
      const valid = item?.name === nearby && Number.isFinite(item.lat) && Math.abs(item.lat) <= 90
        && Number.isFinite(item.lon) && Math.abs(item.lon) <= 180;
      if ((!known && !valid) || places.some(city => city.name === item.name)) {
        throw new Error('Некорректное место');
      }
      places.push(known || item);
    }
    active = places.some(city => city.name === saved.active) ? saved.active : places[0]?.name || '';
  } catch (error) {
    console.warn('Чтение городов', error);
    active = places[0]?.name || '';
    warning.textContent = 'Список не удалось прочитать полностью. Добавьте недостающие города заново.';
  }
}

remove.addEventListener('click', () => {
  places = places.filter(city => city.name !== active);
  reports.delete(active);
  active = places[0]?.name || '';
  save();
  draw();
  input.focus();
});

function draw() {
  const focused = list.contains(document.activeElement);
  list.replaceChildren();
  for (const city of places) {
    const button = document.createElement('button');
    button.setAttribute('aria-pressed', String(city.name === active));
    button.textContent = city.name;
    const result = reports.get(city.name);
    const value = document.createElement('span');
    value.textContent = result?.error ? '!' : result?.current ? Math.round(result.current.temperature_2m) + '°' : '…';
    button.append(value);
    button.addEventListener('click', () => {
      active = city.name;
      save();
      draw();
    });
    list.append(button);
  }
  if (focused) list.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  document.querySelector('#quick').hidden = places.length > 0;
  place.textContent = active || 'Погода на три дня';
  message.textContent = active ? '' : 'Добавьте город, чтобы увидеть прогноз.';
  refresh.disabled = !places.length;
  showWeather(active, reports.get(active));
  remove.hidden = !active;
}

async function load(city) {
  // При повторном обновлении только последний запрос меняет прогноз.
  const loading = { pending: true };
  reports.set(city.name, loading);
  draw();
  try {
    const result = await forecast(city);
    if (reports.get(city.name) === loading) reports.set(city.name, result);
  } catch (error) {
    console.warn('Погода', error);
    if (reports.get(city.name) === loading) reports.set(city.name, { error: true });
  }
  draw();
}

refresh.addEventListener('click', () => places.forEach(load));

function add(city) {
  const index = places.findIndex(item => item.name === city.name);
  if (index >= 0) places[index] = city;
  else places.push(city);
  active = city.name;
  input.value = '';
  geo.textContent = '';
  options.hidden = true;
  hint.textContent = index >= 0 ? 'Это место уже есть в списке.' : '';
  save();
  load(city);
}

function normalize(text) {
  return text.toLowerCase().trim().replaceAll('ё', 'е').replace(/[- ]+/g, ' ');
}

for (const city of cities.slice(0, 3)) {
  const button = document.createElement('button');
  button.textContent = city.name;
  button.addEventListener('click', () => add(city));
  document.querySelector('#quick').append(button);
}

input.addEventListener('input', () => {
  const query = normalize(input.value);
  const matches = cities.filter(city => normalize(city.name).includes(query)).slice(0, 6);
  hint.textContent = query && !matches.length ? 'Такого города нет в справочнике.' : '';
  options.replaceChildren();
  options.hidden = !query || !matches.length;
  for (const city of matches) {
    const option = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = city.name;
    button.addEventListener('click', () => {
      add(city);
      input.blur();
    });
    option.append(button);
    options.append(option);
  }
});

input.addEventListener('keydown', event => {
  if (event.key === 'Escape') options.hidden = true;
  if (event.key === 'ArrowDown' && !options.hidden) {
    event.preventDefault();
    options.querySelector('button').focus();
  }
});

document.querySelector('#search').addEventListener('submit', event => {
  event.preventDefault();
  const match = cities.find(city => normalize(city.name) === normalize(input.value));
  if (match) add(match);
  else hint.textContent = 'Введите полное название города из списка.';
});

const locate = document.querySelector('#locate');
const geo = document.querySelector('#geo');

function findLocation() {
  const previous = active;
  locate.disabled = true;
  geo.textContent = 'Определяем местоположение…';
  function failed() {
    locate.disabled = false;
    geo.textContent = 'Местоположение недоступно. Укажите город в поле выше.';
    if (!places.length) input.focus();
  }
  if (!navigator.geolocation) return failed();
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    locate.disabled = false;
    geo.textContent = '';
    if (active !== previous || input.value.trim()) return;
    add({ name: nearby, lat: +coords.latitude.toFixed(3), lon: +coords.longitude.toFixed(3) });
    hint.textContent = '';
  }, failed, { timeout: 10000 });
}

locate.addEventListener('click', findLocation);
restore();
places.forEach(load);
draw();
if (!places.length) findLocation();
