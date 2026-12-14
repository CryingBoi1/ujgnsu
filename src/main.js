const STORAGE_KEY = 'colorpicker-favorites';
const HARMONY_OFFSETS = [0, 180, 150, 210, 30];

const colorPicker = document.querySelector('#color-picker');
const hexInput = document.querySelector('#hex-input');
const colorError = document.querySelector('#color-error');
const paletteGrid = document.querySelector('#palette-grid');
const saveButton = document.querySelector('#save-palette');
const favoritesList = document.querySelector('#favorites-list');
const favoritesCount = document.querySelector('#favorites-count');
const appStatus = document.querySelector('#app-status');
const clickCount = document.querySelector('#click-count');

let currentColors = [];
let clicks = 0;
let favorites = loadFavorites();

function showStatus(message, isError = false) {
  appStatus.textContent = message;
  appStatus.classList.toggle('is-error', isError);
}

function normalizeHex(value) {
  const hex = value.trim().replace(/^#/, '');
  return /^[\da-fA-F]{6}$/.test(hex) ? `#${hex.toUpperCase()}` : null;
}

function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    throw new Error('Невозможно преобразовать некорректный HEX-код.');
  }

  const value = normalized.slice(1);
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function rgbToHsl({ r, g, b }) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;
  let saturation = 0;
  const lightness = (max + min) / 2;

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === red) {
      hue = ((green - blue) / delta) % 6;
    } else if (max === green) {
      hue = (blue - red) / delta + 2;
    } else {
      hue = (red - green) / delta + 4;
    }
    hue *= 60;
  }

  return { h: (hue + 360) % 360, s: saturation * 100, l: lightness * 100 };
}

function hslToHex(hue, saturation, lightness) {
  const h = ((hue % 360) + 360) % 360;
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs((h / 60) % 2 - 1));
  const match = l - chroma / 2;
  let channels;

  if (h < 60) channels = [chroma, x, 0];
  else if (h < 120) channels = [x, chroma, 0];
  else if (h < 180) channels = [0, chroma, x];
  else if (h < 240) channels = [0, x, chroma];
  else if (h < 300) channels = [x, 0, chroma];
  else channels = [chroma, 0, x];

  return `#${channels
    .map((channel) => Math.round((channel + match) * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function getPalette(hex) {
  const base = rgbToHsl(hexToRgb(hex));
  return HARMONY_OFFSETS.map((offset, index) => {
    if (index === 0) return normalizeHex(hex);
    return hslToHex(base.h + offset, base.s, base.l);
  });
}

function getTextColor(hex) {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.55 ? '#172033' : '#FFFFFF';
}

function renderPalette(colors) {
  currentColors = colors;
  paletteGrid.replaceChildren();

  colors.forEach((hex, index) => {
    const rgb = hexToRgb(hex);
    const card = document.createElement('article');
    card.className = 'color-card';

    const swatch = document.createElement('div');
    swatch.className = 'color-swatch';
    swatch.style.backgroundColor = hex;
    swatch.style.color = getTextColor(hex);
    const name = document.createElement('span');
    name.textContent = index === 0 ? 'Основной' : `Цвет ${index + 1}`;
    const value = document.createElement('strong');
    value.textContent = hex;
    swatch.append(name, value);

    const actions = document.createElement('div');
    actions.className = 'color-actions';
    actions.append(
      createCopyButton('HEX', hex),
      createCopyButton('RGB', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`),
    );
    card.append(swatch, actions);
    paletteGrid.append(card);
  });
}

function createCopyButton(label, value) {
  const button = document.createElement('button');
  button.className = 'copy-button';
  button.type = 'button';
  button.textContent = `Копировать ${label}`;
  button.addEventListener('click', async () => {
    try {
      if (!navigator.clipboard) {
        throw new Error('Буфер обмена недоступен в этом браузере или контексте.');
      }
      await navigator.clipboard.writeText(value);
      showStatus(`${label} ${value} скопирован.`);
    } catch (error) {
      showStatus(error.message || `Не удалось скопировать ${label}.`, true);
    }
  });
  return button;
}

function updateColor(hex) {
  colorError.textContent = '';
  hexInput.removeAttribute('aria-invalid');
  hexInput.value = hex.slice(1);
  colorPicker.value = hex;
  renderPalette(getPalette(hex));
}

function validateHexInput() {
  const hex = normalizeHex(hexInput.value);
  if (!hex) {
    currentColors = [];
    colorError.textContent = 'Введите HEX-код из 6 символов, например 3B82F6.';
    hexInput.setAttribute('aria-invalid', 'true');
    return;
  }
  updateColor(hex);
}

function loadFavorites() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed) || parsed.some((item) =>
      !item || typeof item.id !== 'string' || !Array.isArray(item.colors) ||
      item.colors.length !== HARMONY_OFFSETS.length ||
      item.colors.some((color) => !normalizeHex(color))
    )) {
      throw new Error('В сохранённых палитрах обнаружены некорректные данные.');
    }
    return parsed;
  } catch (error) {
    showStatus(error.message || 'Не удалось прочитать избранные палитры.', true);
    return [];
  }
}

function persistFavorites(nextFavorites) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFavorites));
    return true;
  } catch (error) {
    showStatus(error.message || 'Не удалось сохранить избранные палитры.', true);
    return false;
  }
}

function renderFavorites() {
  favoritesList.replaceChildren();
  favoritesCount.textContent = String(favorites.length);

  if (favorites.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'Здесь появятся палитры, которые вы сохраните.';
    favoritesList.append(empty);
    return;
  }

  favorites.forEach((favorite) => {
    const item = document.createElement('article');
    item.className = 'favorite-item';
    const swatches = document.createElement('div');
    swatches.className = 'favorite-swatches';
    favorite.colors.forEach((hex) => {
      const swatch = document.createElement('span');
      swatch.className = 'favorite-swatch';
      swatch.style.backgroundColor = hex;
      swatch.title = hex;
      swatches.append(swatch);
    });

    const label = document.createElement('span');
    label.className = 'favorite-label';
    label.textContent = favorite.colors[0];
    const removeButton = document.createElement('button');
    removeButton.className = 'text-button';
    removeButton.type = 'button';
    removeButton.textContent = 'Удалить';
    removeButton.setAttribute('aria-label', `Удалить палитру ${favorite.colors[0]} из избранного`);
    removeButton.addEventListener('click', () => removeFavorite(favorite.id));
    item.append(swatches, label, removeButton);
    favoritesList.append(item);
  });
}

function saveFavorite() {
  if (currentColors.length !== HARMONY_OFFSETS.length) {
    showStatus('Сначала выберите корректный цвет.', true);
    return;
  }
  const updatedFavorites = [{
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    colors: [...currentColors],
  }, ...favorites];
  if (persistFavorites(updatedFavorites)) {
    favorites = updatedFavorites;
    renderFavorites();
    showStatus('Палитра добавлена в избранное.');
  }
}

function removeFavorite(id) {
  const updatedFavorites = favorites.filter((favorite) => favorite.id !== id);
  if (persistFavorites(updatedFavorites)) {
    favorites = updatedFavorites;
    renderFavorites();
    showStatus('Палитра удалена из избранного.');
  }
}

function navigateTo(page) {
  document.querySelectorAll('[data-page]').forEach((button) => {
    if (button.classList.contains('nav-link')) {
      button.classList.toggle('is-active', button.dataset.page === page);
    }
  });
  showStatus('');
}

function moveGradientButton() {
  const button = document.querySelector('#gradient-button');
  const bounds = button.getBoundingClientRect();
  const margin = 12;
  const maxLeft = Math.max(margin, document.documentElement.clientWidth - bounds.width - margin);
  const maxTop = Math.max(margin, document.documentElement.clientHeight - bounds.height - margin);
  let nextLeft = margin + Math.random() * (maxLeft - margin);
  let nextTop = margin + Math.random() * (maxTop - margin);

  if (Math.hypot(nextLeft - bounds.left, nextTop - bounds.top) < 80) {
    if (maxLeft - margin >= maxTop - margin && maxLeft > margin) {
      nextLeft = bounds.left - margin > (maxLeft - margin) / 2 ? margin : maxLeft;
    } else if (maxTop > margin) {
      nextTop = bounds.top - margin > (maxTop - margin) / 2 ? margin : maxTop;
    }
  }

  if (button.style.position !== 'fixed') {
    button.style.position = 'fixed';
    button.style.left = `${bounds.left}px`;
    button.style.top = `${bounds.top}px`;
    requestAnimationFrame(() => {
      button.style.left = `${nextLeft}px`;
      button.style.top = `${nextTop}px`;
    });
    return;
  }

  button.style.left = `${nextLeft}px`;
  button.style.top = `${nextTop}px`;
}

colorPicker.addEventListener('input', () => updateColor(colorPicker.value.toUpperCase()));
hexInput.addEventListener('change', validateHexInput);
hexInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') validateHexInput();
});
saveButton.addEventListener('click', saveFavorite);
document.querySelector('#click-button').addEventListener('click', () => {
  clicks += 1;
  clickCount.textContent = String(clicks);
});
document.querySelectorAll('[data-page]').forEach((button) => {
  button.addEventListener('click', () => navigateTo(button.dataset.page));
});
document.querySelector('#gradient-button').addEventListener('click', moveGradientButton);

renderPalette(getPalette(colorPicker.value));
renderFavorites();
