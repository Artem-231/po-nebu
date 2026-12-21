import { conditions } from './data.js';

export async function forecast(city) {
  const params = new URLSearchParams({
    latitude: city.lat,
    longitude: city.lon,
    timezone: 'auto',
    current: 'temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m',
    daily: 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max',
    wind_speed_unit: 'ms',
    forecast_days: 3
  });
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
    cache: 'no-store', signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const { current, daily } = await response.json();
  if (![current.temperature_2m, current.weather_code, current.wind_speed_10m,
    current.relative_humidity_2m].every(Number.isFinite)) throw new Error('Нет текущей погоды');
  const columns = [daily.temperature_2m_max, daily.temperature_2m_min, daily.weather_code];
  if (!Array.isArray(daily.time) || daily.time.length !== 3 ||
      !daily.time.every(date => typeof date === 'string' && Number.isFinite(Date.parse(date))) ||
      !columns.every(values => Array.isArray(values) && values.length === 3 && values.every(Number.isFinite))) {
    throw new Error('Неполный прогноз');
  }
  return { current, daily, stamp: new Date().toLocaleTimeString('ru', { timeStyle: 'short' }) };
}

function description(code) {
  const match = conditions.find(([codes]) => codes.includes(code));
  return match ? match[1] : 'Нет описания';
}

export function showWeather(name, report) {
  const now = document.querySelector('#now');
  const outlook = document.querySelector('#outlook');
  const message = document.querySelector('#message');
  now.hidden = outlook.hidden = !report?.current;
  if (!name) return;
  if (!report || report.pending) {
    message.textContent = 'Загружаем прогноз…';
    return;
  }
  if (report.error) {
    message.textContent = 'Не удалось получить прогноз. Проверьте сеть и нажмите «Обновить».';
    return;
  }
  const { current, daily, stamp } = report;
  document.querySelector('#degrees').textContent = Math.round(current.temperature_2m) + '°';
  document.querySelector('#description').textContent = description(current.weather_code);
  document.querySelector('#details').textContent =
    'Ветер ' + current.wind_speed_10m + ' м/с · Влажность ' + current.relative_humidity_2m + '%';
  const days = document.querySelector('#days');
  days.replaceChildren();
  daily.time.forEach((date, index) => {
    const row = document.createElement('div');
    const day = new Date(date + 'T12:00:00').toLocaleDateString('ru', {
      weekday: 'short', day: 'numeric', month: 'short'
    });
    const label = description(daily.weather_code[index]);
    const rain = daily.precipitation_probability_max?.[index];
    const range = Math.round(daily.temperature_2m_min[index]) + '° / ' + Math.round(daily.temperature_2m_max[index]) + '°';
    for (const text of [index === 0 ? 'Сегодня' : day, label,
      Number.isFinite(rain) ? 'Осадки ' + rain + '%' : 'Осадки —', range]) {
      const cell = document.createElement('span');
      cell.textContent = text;
      row.append(cell);
    }
    days.append(row);
  });
  document.querySelector('#stamp').textContent = 'Минимум / максимум в °C · Обновлено в ' + stamp;
}
