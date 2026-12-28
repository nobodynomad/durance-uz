(async () => {
  const form = document.getElementById('theme-form');
  const controls = [...form.querySelectorAll('select[name]')];
  const root = document.documentElement;
  const studio = window.MorphStudio;
  const status = document.getElementById('type-status');
  const submit = form.querySelector('[type="submit"]');
  const fonts = [
    ['Bounded', '"Bounded", sans-serif'], ['Jost', '"Jost", sans-serif'],
    ['Playfair Display', '"Playfair Display", serif'], ['Системный', 'system-ui, sans-serif'],
    ['Georgia', 'Georgia, serif'], ['Arial', 'Arial, sans-serif'],
    ['Моноширинный', 'ui-monospace, monospace']
  ];
  for (const control of controls) {
    const choices = control.name === 'root-size'
      ? ['87.5%', '100%', '112.5%', '125%'].map(value => [value, value]) : fonts;
    for (const [label, value] of choices) control.add(new Option(label, value));
  }
  let dirty = false;
  let revision;
  function useSaved() {
    dirty = false;
    revision = studio.state?.revision;
    for (const control of controls) root.style.removeProperty('--morph-' + control.name);
    const css = getComputedStyle(root);
    for (const control of controls) {
      const saved = css.getPropertyValue('--morph-' + control.name).trim();
      if (![...control.options].some(option => option.value === saved)) control.add(new Option(saved, saved));
      control.value = saved;
      control.dispatchEvent(new Event('morph:select-sync'));
      control.dataset.saved = saved;
    }
  }
  form.addEventListener('input', () => {
    dirty = true;
    for (const control of controls) root.style.setProperty('--morph-' + control.name, control.value);
    status.textContent = '';
  });
  form.addEventListener('reset', event => {
    event.preventDefault();
    useSaved();
    status.textContent = '';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const typography = Object.fromEntries(controls.filter(c => c.value !== c.dataset.saved).map(c => [c.name, c.value]));
    submit.disabled = true;
    try {
      await studio.save({typography}, revision);
      useSaved();
      status.textContent = 'Шрифты сохранены в проекте.';
    } catch (error) {
      status.textContent = error.message;
      revision = studio.state?.revision;
    } finally { submit.disabled = !studio.state; }
  });
  window.addEventListener('morph-theme-change', () => { if (!dirty) useSaved(); });
  await studio.ready;
  useSaved();
  submit.disabled = !studio.state;
  if (!studio.state) status.textContent = 'Для сохранения откройте каталог через npm start.';
})();
