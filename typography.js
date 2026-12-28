(() => {
  const defaults = JSON.parse(document.getElementById('typography-data').textContent);
  const studio = window.MorphStudio;
  const stepPrefix = '--type-size-';
  const steps = Object.keys(defaults).filter(token => token.startsWith(stepPrefix));
  const viewports = { desktop: 'Компьютер', tablet: 'Планшет', mobile: 'Телефон' };
  const examples = {
    display: ['Крупный заголовок', 'Ароматы для дома'],
    title: ['Заголовок раздела', 'Новая коллекция'],
    heading: ['Подзаголовок', 'Цветочные ароматы'],
    metric: ['Числа и суммы', '125 000 сум'],
    body: ['Основной текст', 'Тёплый аромат с нотами ванили и кедра.'],
    'body-small': ['Мелкий основной текст', 'Доставка доступна по всему Узбекистану.'],
    label: ['Метка и кнопка', 'В корзину'],
    caption: ['Подпись', 'Сделано во Франции'],
    control: ['Значение поля', 'Электронная почта']
  };
  const metrics = {
    size: { label: 'Ступень размера' },
    leading: { label: 'Высота строки', unit: '', min: 0.25, max: 10 },
    weight: { label: 'Насыщенность', unit: '', min: 1, max: 1000 },
    tracking: { label: 'Межбуквенный интервал, em', unit: 'em', min: -1, max: 1 }
  };
  const list = document.getElementById('type-list');
  const rowTemplate = document.getElementById('type-row');
  const viewportPicker = document.getElementById('type-viewport');
  const status = document.getElementById('type-status');
  const stepStatus = document.getElementById('type-step-status');
  const stepList = document.getElementById('type-steps');
  const stepTemplate = document.getElementById('type-step');
  const stepDialog = document.getElementById('type-step-dialog');
  const stepForm = document.getElementById('type-step-form');
  const stepInput = document.getElementById('type-step-size');
  const stepPreview = document.getElementById('type-step-preview');
  const stepReset = stepForm.querySelector('[data-reset]');
  const dialog = document.getElementById('type-dialog');
  const form = document.getElementById('type-form');
  const editorFields = document.getElementById('type-fields');
  const preview = document.getElementById('type-example');
  const previewViewport = document.getElementById('type-example-viewport');
  const previewToken = document.getElementById('type-example-token');
  const previewText = document.getElementById('type-example-text');
  const reset = form.querySelector('[data-reset]');
  const number = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
  const fields = [];
  const rows = [];
  const tiles = [];
  let editing, editingStep, revision, saving = false;

  const stepLabel = token => 'Ступень ' + token.slice(stepPrefix.length);
  const sizePixels = value => parseFloat(value) * (value.endsWith('rem') ? 16 : 1);
  function sizeLabel(value) {
    const pixels = sizePixels(value);
    return Number.isFinite(pixels) ? number.format(pixels) + ' px' : value;
  }
  const stepOption = (token, css) => `${stepLabel(token)} · ${sizeLabel(css.getPropertyValue(token).trim())}`;

  function addField(group, metric, viewport) {
    const config = metrics[metric];
    const label = document.createElement('label');
    label.className = 'text-label';
    label.textContent = config.label;
    const wrapper = document.createElement('span');
    const isSize = metric === 'size';
    wrapper.className = isSize ? 'select' : 'input-text';
    const input = document.createElement(isSize ? 'select' : 'input');
    input.className = isSize ? 'select__input' : 'input-text__input text-numeric';
    if (!isSize) {
      input.type = 'number';
      input.inputMode = 'decimal';
      input.min = config.min;
      input.max = config.max;
      input.step = 'any';
      input.required = true;
    }
    if (viewport) input.setAttribute('aria-label', `${config.label} · ${viewports[viewport]}`);
    wrapper.append(input);
    label.append(wrapper);
    group.append(label);
    fields.push({ input, metric, viewport });
  }

  for (const [viewport, name] of Object.entries(viewports)) {
    const group = document.createElement('fieldset');
    group.className = 'type-fields';
    const legend = document.createElement('legend');
    legend.className = 'text-label';
    legend.textContent = name;
    group.append(legend);
    addField(group, 'size', viewport);
    addField(group, 'leading', viewport);
    editorFields.append(group);
  }
  const sharedFields = document.createElement('div');
  sharedFields.className = 'type-fields type-fields-shared';
  addField(sharedFields, 'weight');
  addField(sharedFields, 'tracking');
  editorFields.append(sharedFields);

  for (const token of steps) {
    const tile = stepTemplate.content.firstElementChild.cloneNode(true);
    const button = tile.querySelector('button');
    const value = tile.querySelector('[data-step-size]');
    const title = stepLabel(token);
    tile.querySelector('.type-step-example').style.fontSize = `var(${token})`;
    tile.querySelector('[data-step-name]').textContent = title;
    button.setAttribute('aria-label', 'Изменить размер · ' + title);
    const entry = { token, title, button, value };
    button.addEventListener('click', () => editStep(entry));
    stepList.append(tile);
    tiles.push(entry);
  }

  for (const name of Object.keys(defaults).filter(key => key.endsWith('-size-desktop'))) {
    const role = name.slice('--type-'.length, -'-size-desktop'.length);
    const [label, sample] = examples[role] || [role, 'Пример текста'];
    const row = rowTemplate.content.firstElementChild.cloneNode(true);
    const example = row.querySelector('[data-type-example]');
    const text = row.querySelector('[data-type-sample]');
    const size = row.querySelector('[data-type-size]');
    const button = row.querySelector('button');
    row.querySelector('[data-type-name]').textContent = label;
    row.querySelector('[data-type-class]').textContent = '.text-' + role;
    text.className = 'text-' + role;
    text.textContent = sample;
    button.setAttribute('aria-label', 'Изменить · ' + label);
    const entry = { role, label, sample, example, size, button };
    button.addEventListener('click', () => edit(entry));
    list.append(row);
    rows.push(entry);
  }

  function linkedStep(token, css) {
    const binding = studio.state?.typography[token] ?? defaults[token];
    const step = /^var\((--type-size-[0-9]+)\)$/.exec(binding)?.[1];
    if (steps.includes(step) && css.getPropertyValue(step).trim() === css.getPropertyValue(token).trim()) return step;
    return '';
  }

  function updateRows() {
    const css = getComputedStyle(document.documentElement);
    for (const { token, value, button } of tiles) {
      value.textContent = sizeLabel(css.getPropertyValue(token).trim());
      button.disabled = !studio.state;
    }
    for (const { example, role, size, button } of rows) {
      example.dataset.typeViewport = viewportPicker.value;
      const token = `--type-${role}-size-${viewportPicker.value}`;
      const step = linkedStep(token, css);
      const label = sizeLabel(css.getPropertyValue(token).trim());
      size.textContent = step ? `${stepLabel(step)} · ${label}` : label;
      button.disabled = !studio.state;
    }
    if (dialog.open) {
      for (const { input, metric } of fields) {
        if (metric !== 'size') continue;
        for (const option of input.options) {
          if (option.value) option.text = stepOption(option.value, css);
        }
        input.dispatchEvent(new Event('morph:select-sync'));
      }
    }
  }

  function editStep(entry) {
    editingStep = entry;
    revision = studio.state.revision;
    document.getElementById('type-step-title').textContent = entry.title;
    document.getElementById('type-step-token').textContent = entry.token;
    stepForm.querySelector('[role=status]').textContent = '';
    const current = sizePixels(getComputedStyle(document.documentElement).getPropertyValue(entry.token).trim());
    stepInput.value = stepInput.defaultValue = Number.isFinite(current) ? current : sizePixels(defaults[entry.token]);
    stepPreview.style.fontSize = `var(${entry.token})`;
    stepReset.hidden = !Object.hasOwn(studio.state.typography, entry.token);
    stepDialog.showModal();
    stepInput.focus();
  }

  const fieldValue = ({ input, metric }) => metric === 'size' ? input.value : input.valueAsNumber;

  function cssValue(field) {
    const value = fieldValue(field);
    return field.metric === 'size' ? `var(${value})` : Number(value.toFixed(6)) + metrics[field.metric].unit;
  }

  function updatePreview(viewport) {
    for (const field of fields) {
      if (field.input.validity.valid && fieldValue(field) !== field.initial) {
        preview.style.setProperty(field.token, cssValue(field));
      } else {
        preview.style.removeProperty(field.token);
      }
    }
    preview.dataset.typeViewport = viewport;
    previewViewport.textContent = viewports[viewport];
    previewToken.textContent = `--type-${editing.role}-size-${viewport}`;
  }

  function edit(entry) {
    editing = entry;
    revision = studio.state.revision;
    document.getElementById('type-title').textContent = entry.label;
    previewText.className = 'text-' + entry.role;
    previewText.textContent = entry.sample;
    preview.removeAttribute('style');
    form.querySelector('[role=status]').textContent = '';
    const css = getComputedStyle(document.documentElement);
    for (const field of fields) {
      const { input, metric, viewport } = field;
      field.token = `--type-${entry.role}-${metric}${viewport ? '-' + viewport : ''}`;
      const current = css.getPropertyValue(field.token).trim();
      if (metric === 'size') {
        const step = linkedStep(field.token, css);
        input.replaceChildren(...steps.map(token => new Option(stepOption(token, css), token)));
        if (!step) input.add(new Option('Текущий размер · ' + sizeLabel(current), ''), 0);
        input.value = step;
        input.dispatchEvent(new Event('morph:select-sync'));
      } else {
        const value = parseFloat(current);
        input.value = Number.isFinite(value) ? value : parseFloat(defaults[field.token]);
      }
      field.initial = fieldValue(field);
    }
    reset.hidden = !fields.some(({ token }) => Object.hasOwn(studio.state.typography, token));
    updatePreview(viewportPicker.value);
    dialog.showModal();
    const active = fields.find(field => field.metric === 'size' && field.viewport === viewportPicker.value).input;
    (active.parentElement.querySelector('.select__control') || active).focus();
  }

  async function save(targetForm, typography, title) {
    if (saving) return;
    const targetDialog = targetForm.closest('dialog');
    if (!Object.keys(typography).length) {
      targetDialog.close();
      return;
    }
    saving = true;
    for (const control of targetForm.elements) control.disabled = true;
    const message = targetForm.querySelector('[role=status]');
    message.textContent = 'Сохраняю…';
    try {
      await studio.save({ typography }, revision);
      const feedback = targetForm === stepForm ? stepStatus : status;
      feedback.textContent = `${title} · настройки сохранены в проекте`;
      targetDialog.close();
    } catch (error) {
      message.textContent = error.message;
      revision = studio.state?.revision;
    } finally {
      saving = false;
      for (const control of targetForm.elements) control.disabled = false;
      if (targetDialog.open) targetForm.querySelector('[type=submit]').focus();
    }
  }

  form.addEventListener('input', event => {
    const field = fields.find(({ input }) => input === event.target);
    if (!field) return;
    updatePreview(field.viewport || preview.dataset.typeViewport);
    form.querySelector('[role=status]').textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = fields.filter(field => fieldValue(field) !== field.initial);
    save(form, Object.fromEntries(values.map(field => [field.token, cssValue(field)])), editing.label);
  });
  reset.addEventListener('click', () => save(form, Object.fromEntries(fields.map(({ token }) => [token, null])), editing.label));
  stepInput.addEventListener('input', () => {
    stepPreview.style.fontSize = stepInput.validity.valid ? stepInput.valueAsNumber / 16 + 'rem' : `var(${editingStep.token})`;
    stepForm.querySelector('[role=status]').textContent = '';
  });
  stepForm.addEventListener('submit', event => {
    event.preventDefault();
    const pixels = stepInput.valueAsNumber;
    if (pixels === Number(stepInput.defaultValue)) {
      stepDialog.close();
      return;
    }
    const size = Number((pixels / 16).toFixed(6)) + 'rem';
    save(stepForm, { [editingStep.token]: size }, editingStep.title);
  });
  stepReset.addEventListener('click', () => save(stepForm, { [editingStep.token]: null }, editingStep.title));
  for (const editor of [dialog, stepDialog]) {
    editor.querySelector('[data-cancel]').addEventListener('click', () => editor.close());
    editor.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  }
  dialog.addEventListener('close', () => editing.button.focus({ preventScroll: true }));
  stepDialog.addEventListener('close', () => editingStep.button.focus({ preventScroll: true }));
  viewportPicker.addEventListener('change', updateRows);
  window.addEventListener('morph-theme-change', updateRows);
  studio.ready.then(() => {
    if (!studio.state) stepStatus.textContent = 'Чтобы сохранить изменения, откройте редактор через npm start.';
    updateRows();
  });
})();
