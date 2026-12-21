const colorPicker = document.querySelector('#color-picker');
const hexInput = document.querySelector('#hex-input');
const colorError = document.querySelector('#color-error');
const paletteGrid = document.querySelector('#palette-grid');
const paletteGradient = document.querySelector('#palette-gradient');
const appStatus = document.querySelector('#app-status');
const clickCount = document.querySelector('#click-count');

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
    const response = await fetch('/api/palette/state', hex
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ color: hex }),
        }
      : undefined);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Не удалось построить палитру.');
    }
    colorPicker.value = data.color;
    hexInput.value = data.color.slice(1);
    renderPalette(data.colors, data.textColors);
    showStatus('');
  } catch (error) {
    paletteGrid.replaceChildren();
    paletteGradient.style.background = '';
    paletteGradient.removeAttribute('aria-label');
    colorError.textContent = error.message;
    hexInput.setAttribute('aria-invalid', 'true');
    showStatus(error.message, true);
  }
}

function renderPalette(colors, textColors) {
  paletteGrid.replaceChildren();
  colorError.textContent = '';
  hexInput.removeAttribute('aria-invalid');
  paletteGradient.style.background = `linear-gradient(90deg, ${colors
    .map((color, index) => `${color} ${(index / (colors.length - 1)) * 100}%`)
    .join(', ')})`;
  paletteGradient.setAttribute('aria-label', `Градиент из цветов: ${colors.join(', ')}`);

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

colorPicker.addEventListener('input', () => updateColor(colorPicker.value.toUpperCase()));
hexInput.addEventListener('change', validateHexInput);
hexInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') validateHexInput();
});
document.querySelector('#click-button').addEventListener('click', () => {
  clicks += 1;
  clickCount.textContent = String(clicks);
});
document.querySelectorAll('[data-page]').forEach((button) => {
  button.addEventListener('click', () => navigateTo(button.dataset.page));
});

loadPalette();
