(async () => {
  const palette = JSON.parse(document.getElementById('palette-data').textContent);
  const studio = window.MorphStudio;
  const families = {
    neutral: 'Нейтральные', accent: 'Акцент', success: 'Успех',
    attention: 'Предупреждение', danger: 'Ошибка', info: 'Информация'
  };
  const names = {
    'background-neutral-1-rest': 'Фон страницы и полей ввода', 'background-neutral-1-hover': 'Прозрачная кнопка при наведении',
    'background-neutral-2-rest': 'Фон карточки и кнопки Default', 'background-neutral-2-hover': 'Кнопка Default при наведении',
    'background-neutral-3-rest': 'Фон выделенной поверхности', 'background-neutral-3-hover': 'Выделенная поверхность при наведении',
    'background-accent-1-rest': 'Фон основной кнопки', 'background-accent-1-hover': 'Основная кнопка при наведении',
    'background-button-secondary-hover': 'Фон и обводка кнопки Secondary при наведении',
    'background-accent-2-rest': 'Светлый акцентный фон', 'background-accent-2-hover': 'Светлый акцент при наведении',
    'background-accent_surface-1-rest': 'Акцентная поверхность · уровень 1',
    'background-accent_surface-2-rest': 'Акцентная поверхность · уровень 2',
    'background-accent_surface-3-rest': 'Акцентная поверхность · уровень 3',
    'background-disabled': 'Фон недоступного элемента', 'background-inverted': 'Тёмный фон',
    'background-backdrop': 'Затемнение за модальным окном', 'foreground-neutral-1': 'Основной текст и заголовки',
    'foreground-neutral-2': 'Подписи и пояснения', 'foreground-neutral-3': 'Подсказка в пустом поле',
    'foreground-control-icon': 'Иконки полей ввода', 'foreground-disabled': 'Текст недоступного элемента',
    'foreground-button-secondary-hover': 'Текст кнопки Secondary при наведении',
    'foreground-on-emphasis': 'Текст на основной кнопке',
    'foreground-inverted-1': 'Основной текст на тёмном фоне',
    'foreground-inverted-2': 'Подписи и пояснения на тёмном фоне',
    'foreground-accent': 'Акцентный текст и выбранная вкладка', 'foreground-link-1-rest': 'Основная ссылка',
    'foreground-link-1-hover': 'Основная ссылка при наведении', 'foreground-link-2-rest': 'Второстепенная ссылка',
    'foreground-link-2-hover': 'Второстепенная ссылка при наведении', 'foreground-link-on-emphasis-rest': 'Ссылка на акцентном фоне',
    'foreground-link-on-emphasis-hover': 'Ссылка на акцентном фоне при наведении', 'border-neutral-1': 'Контуры полей ввода',
    'border-control-hover': 'Контуры полей ввода и чекбоксов при наведении',
    'border-neutral-2': 'Границы карточек и разделители', 'border-accent-1': 'Акцентный контур и обводка кнопки Secondary',
    'border-accent-2': 'Светлый акцентный контур', 'border-disabled': 'Контур недоступного элемента',
    'border-on-emphasis-1': 'Контур на акцентном фоне', 'border-on-emphasis-2': 'Второй контур на акцентном фоне',
    'focus-outline-color': 'Обводка фокуса', 'focus-shadow-color': 'Подложка обводки фокуса'
  };
  for (const family of ['success', 'attention', 'danger', 'info']) {
    const title = families[family] + ' · ';
    Object.assign(names, {
      ['background-' + family + '-1-rest']: title + 'насыщенный фон',
      ['background-' + family + '-1-hover']: title + 'насыщенный фон при наведении',
      ['background-' + family + '-2-rest']: title + 'светлый фон',
      ['background-' + family + '-2-hover']: title + 'светлый фон при наведении',
      ['foreground-' + family]: title + 'текст', ['foreground-' + family + '-icon']: title + 'иконка',
      ['border-' + family + '-1']: title + 'яркий контур', ['border-' + family + '-2']: title + 'светлый контур'
    });
  }
  const root = document.documentElement;
  const status = document.getElementById('palette-status');
  const dialog = document.getElementById('shade-dialog');
  const form = document.getElementById('shade-form');
  const field = document.getElementById('shade-hex');
  const picker = document.getElementById('shade-color');
  const message = document.getElementById('shade-message');
  const reset = document.getElementById('shade-reset');
  const search = document.getElementById('role-search');
  const tiles = new Map();
  const rows = new Map();
  const options = document.createElement('select');
  const roleMessage = make('small', '', 'role-message');
  roleMessage.setAttribute('role', 'status');
  let editing, revision, saving = false;

  function make(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  const familyName = id => families[id.split('-')[0]] + ' ' + id.split('-')[1];
  function normalize(text) {
    const hex = text.trim().replace(/^#/, '');
    if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) return '';
    return '#' + (hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex).toUpperCase();
  }
  function visibleHex(id) {
    const [family, step] = id.split('-');
    return studio.state?.shades[id] || normalize(getComputedStyle(root).getPropertyValue('--morph-swatch-' + id)) || palette.scales[family][step];
  }
  function edit(id) {
    editing = id;
    revision = studio.state.revision;
    document.getElementById('shade-title').textContent = familyName(id);
    field.value = picker.value = visibleHex(id);
    field.removeAttribute('aria-invalid');
    message.textContent = '';
    reset.hidden = !Object.hasOwn(studio.state.shades, id);
    dialog.showModal();
    field.focus();
    field.select();
  }

  for (const [family, label] of Object.entries(families)) {
    const title = make('h2', label, 'text-heading');
    title.id = 'scale-' + family;
    const list = make('ul', undefined, 'palette-scale');
    list.style.setProperty('--steps', Object.keys(palette.scales[family]).length);
    list.setAttribute('aria-labelledby', title.id);
    const optgroup = document.createElement('optgroup');
    optgroup.label = label;
    for (const step of Object.keys(palette.scales[family])) {
      const id = family + '-' + step;
      const button = make('button', undefined, 'palette-shade');
      button.type = 'button';
      button.dataset.shade = id;
      button.setAttribute('aria-label', 'Изменить цвет · ' + familyName(id));
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => edit(id));
      const chip = make('span', undefined, 'shade-chip');
      chip.style.background = 'var(--morph-swatch-' + id + ')';
      const code = make('code');
      button.append(chip, make('span', step), code);
      const item = make('li');
      item.append(button);
      list.append(item);
      optgroup.append(new Option(familyName(id), id));
      tiles.set(id, {button, code});
    }
    options.append(optgroup);
    document.getElementById('scale-list').append(title, list);
  }

  for (const [role, defaultShade] of Object.entries(palette.roles)) {
    const shadow = role.startsWith('--shadow-');
    const title = shadow ? 'Тень ' + role.slice(9).toUpperCase() : names[role.slice(6)] || role;
    const row = make('li', undefined, 'palette-role');
    const chip = make('span', undefined, 'role-chip');
    chip.style[shadow ? 'boxShadow' : 'background'] = 'var(' + role + ')';
    const info = make('div');
    info.append(make('span', title), make('code', role));
    const select = options.cloneNode(true);
    select.className = 'select__input';
    const control = make('span', undefined, 'select');
    control.append(select);
    select.dataset.role = role;
    select.setAttribute('aria-label', title);
    select.add(new Option('По умолчанию' + (defaultShade ? ' · ' + familyName(defaultShade) : ''), ''), 0);
    select.addEventListener('change', async () => {
      if (saving) return;
      const shade = select.value || null;
      const currentRevision = studio.state.revision;
      info.append(roleMessage);
      roleMessage.textContent = 'Сохраняю…';
      saving = true;
      refreshView();
      try {
        await studio.save({role, shade}, currentRevision);
        roleMessage.textContent = 'Сохранено в проекте.';
      } catch (error) { roleMessage.textContent = error.message; }
      finally {
        saving = false;
        refreshView();
        if (document.activeElement === document.body) {
          (control.querySelector('.select__control') || select).focus({preventScroll:true});
        }
      }
    });
    row.append(chip, info, control);
    document.getElementById('role-list').append(row);
    rows.set(role, {row, select, title});
  }

  function refreshView() {
    for (const [id, {button, code}] of tiles) {
      button.disabled = !studio.state || saving;
      code.textContent = visibleHex(id);
    }
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const [role, {row, select, title}] of rows) {
      const chosen = studio.state?.roles[role] || '';
      const shade = chosen || palette.roles[role];
      const text = [title, role, shade && familyName(shade), shade && visibleHex(shade)].join(' ').toLowerCase();
      row.hidden = !text.includes(query);
      if (!row.hidden) count++;
      select.disabled = !studio.state || saving;
      select.value = chosen;
      select.dispatchEvent(new Event('morph:select-sync'));
    }
    document.getElementById('empty-roles').hidden = count !== 0;
  }
  async function saveShade(hex) {
    if (saving) return;
    saving = true;
    for (const control of form.elements) control.disabled = true;
    message.textContent = 'Сохраняю…';
    try {
      await studio.save({shade: editing, hex}, revision);
      dialog.close();
      status.textContent = familyName(editing) + ' · ' + visibleHex(editing) + ' · сохранено в проекте.';
    } catch (error) {
      const changed = revision !== studio.state?.revision;
      message.textContent = error.message + (changed ? ' Сейчас в проекте ' + visibleHex(editing) + '.' : '');
      revision = studio.state?.revision;
    } finally {
      saving = false;
      for (const control of form.elements) control.disabled = false;
      refreshView();
      if (!dialog.open) tiles.get(editing).button.focus({preventScroll:true});
    }
  }
  field.addEventListener('input', () => {
    const hex = normalize(field.value);
    if (hex) picker.value = hex;
    field.removeAttribute('aria-invalid');
    message.textContent = '';
  });
  picker.addEventListener('input', () => {
    field.value = picker.value.toUpperCase();
    field.removeAttribute('aria-invalid');
    message.textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const hex = normalize(field.value);
    if (hex) saveShade(hex);
    else {
      field.setAttribute('aria-invalid', 'true');
      message.textContent = 'Введите HEX из трёх или шести цифр, например #007A66.';
      field.focus();
    }
  });
  reset.addEventListener('click', () => saveShade(null));
  document.getElementById('shade-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog && !saving) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });
  search.addEventListener('input', refreshView);
  window.addEventListener('morph-theme-change', refreshView);
  await studio.ready;
  if (!studio.state) status.textContent = 'Для сохранения запустите npm start в папке проекта и откройте палитру на локальном сервере.';
  refreshView();
})();
