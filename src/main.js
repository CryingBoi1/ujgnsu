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
let favorites = [];
let clicks = 0;

function showStatus(message, isError = false) {
  appStatus.textContent = message;
  appStatus.classList.toggle('is-error', isError);
}

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

async function loadPalette(hex) {
  try {
    const response = await fetch(`/api/palette?hex=${encodeURIComponent(hex)}`);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Не удалось построить палитру.');
    }
    renderPalette(data.colors, data.textColors);
  } catch (error) {
    currentColors = [];
    paletteGrid.replaceChildren();
    colorError.textContent = error.message;
    hexInput.setAttribute('aria-invalid', 'true');
  }
}

function renderPalette(colors, textColors) {
  currentColors = colors;
  paletteGrid.replaceChildren();
  colorError.textContent = '';
  hexInput.removeAttribute('aria-invalid');

  colors.forEach((hex, index) => {
    const rgb = hexToRgb(hex);
    const card = document.createElement('article');
    card.className = 'color-card';

    const swatch = document.createElement('div');
    swatch.className = 'color-swatch';
    swatch.style.backgroundColor = hex;
    swatch.style.color = textColors[index];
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
  hexInput.value = hex.slice(1);
  colorPicker.value = hex;
  loadPalette(hex);
}

function validateHexInput() {
  const value = hexInput.value.trim().replace(/^#/, '');
  if (!/^[\da-fA-F]{6}$/.test(value)) {
    currentColors = [];
    colorError.textContent = 'Введите HEX-код из 6 символов, например 3B82F6.';
    hexInput.setAttribute('aria-invalid', 'true');
    return;
  }
  updateColor(`#${value.toUpperCase()}`);
}

async function loadFavorites() {
  try {
    const response = await fetch('/api/favorites');
    if (!response.ok) throw new Error('Не удалось прочитать избранные палитры.');
    favorites = await response.json();
    renderFavorites();
  } catch (error) {
    showStatus(error.message, true);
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
    removeButton.addEventListener('click', () => removeFavorite(favorite.id));
    item.append(swatches, label, removeButton);
    favoritesList.append(item);
  });
}

async function saveFavorite() {
  if (currentColors.length !== 5) {
    showStatus('Сначала выберите корректный цвет.', true);
    return;
  }
  try {
    const response = await fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ colors: currentColors }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось сохранить палитру.');
    await loadFavorites();
    showStatus('Палитра добавлена в избранное.');
  } catch (error) {
    showStatus(error.message, true);
  }
}

async function removeFavorite(id) {
  try {
    const response = await fetch(`/api/favorites/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось удалить палитру.');
    await loadFavorites();
    showStatus('Палитра удалена из избранного.');
  } catch (error) {
    showStatus(error.message, true);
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

loadPalette(colorPicker.value);
loadFavorites();
