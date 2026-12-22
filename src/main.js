const colorPicker = document.querySelector('#color-picker');
const hexInput = document.querySelector('#hex-input');
const colorError = document.querySelector('#color-error');
const paletteGrid = document.querySelector('#palette-grid');
const paletteGradient = document.querySelector('#palette-gradient');
const addColorButton = document.querySelector('#add-color');
const removeColorButton = document.querySelector('#remove-color');
const appStatus = document.querySelector('#app-status');
const clickCount = document.querySelector('#click-count');

const MAX_PALETTE_COLORS = 10;
let clicks = 0;
let paletteRequestQueue = Promise.resolve();
let lastQueuedColor = null;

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

async function loadPalette(hex, action) {
  try {
    const body = hex ? { color: hex } : action ? { action } : null;
    const response = await fetch('/api/palette/state', body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : undefined);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Не удалось построить палитру.');
    }
    colorPicker.value = data.color;
    hexInput.value = data.color.slice(1);
    if (!lastQueuedColor) lastQueuedColor = data.color;
    renderPalette(data.colors, data.textColors);
    showStatus('');
  } catch (error) {
    paletteGrid.replaceChildren();
    paletteGradient.style.background = '';
    paletteGradient.removeAttribute('aria-label');
    removeColorButton.hidden = true;
    colorError.textContent = error.message;
    hexInput.setAttribute('aria-invalid', 'true');
    addColorButton.disabled = false;
    showStatus(error.message, true);
    if (hex && lastQueuedColor === hex) lastQueuedColor = null;
  }
}

function enqueuePaletteLoad(hex, action) {
  if (hex && hex === lastQueuedColor) return;
  if (hex) lastQueuedColor = hex;
  paletteRequestQueue = paletteRequestQueue.then(() => loadPalette(hex, action));
}

function renderPalette(colors, textColors) {
  paletteGrid.replaceChildren();
  colorError.textContent = '';
  hexInput.removeAttribute('aria-invalid');
  paletteGradient.style.background = `linear-gradient(90deg, ${colors
    .map((color, index) => `${color} ${(index / (colors.length - 1)) * 100}%`)
    .join(', ')})`;
  paletteGradient.setAttribute('aria-label', `Градиент из цветов: ${colors.join(', ')}`);
  removeColorButton.hidden = colors.length <= 5;
  addColorButton.disabled = colors.length >= MAX_PALETTE_COLORS;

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
  enqueuePaletteLoad(hex);
}

function validateHexInput() {
  const value = hexInput.value.trim().replace(/^#/, '');
  if (!/^[\da-fA-F]{6}$/.test(value)) {
    colorError.textContent = 'Введите HEX-код из 6 символов, например 3B82F6.';
    hexInput.setAttribute('aria-invalid', 'true');
    return;
  }
  updateColor(`#${value.toUpperCase()}`);
}

function navigateTo(page) {
  document.querySelectorAll('.nav-link[data-page]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.page === page);
  });
  const showGradient = page === 'gradient';
  paletteGrid.hidden = showGradient;
  paletteGradient.hidden = !showGradient;
  showStatus('');
}

colorPicker.addEventListener('change', () => updateColor(colorPicker.value.toUpperCase()));
hexInput.addEventListener('change', validateHexInput);
hexInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') validateHexInput();
});
document.querySelector('#click-button').addEventListener('click', () => {
  clicks += 1;
  clickCount.textContent = String(clicks);
});
addColorButton.addEventListener('click', () => enqueuePaletteLoad(null, 'add_color'));
removeColorButton.addEventListener('click', () => {
  enqueuePaletteLoad(null, 'remove_last_color');
});
document.querySelectorAll('[data-page]').forEach((button) => {
  button.addEventListener('click', () => navigateTo(button.dataset.page));
});

enqueuePaletteLoad();
