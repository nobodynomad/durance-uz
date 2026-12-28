import { createPopper } from '@popperjs/core';
import { triggerChangeEvent, triggerInputEvent } from '../utils/form-helpers.js';

const selector = '.select > select.select__input:not([multiple])';
const controls = new WeakMap();
const menuGap = 8;
const viewportPadding = 8;
let nextId = 0;
let openMenu;

function positionPopup(wrapper, popup) {
	const alignment = getComputedStyle(wrapper).direction === 'rtl' ? 'end' : 'start';
	return createPopper(wrapper, popup, {
		strategy: 'fixed',
		placement: 'bottom-' + alignment,
		modifiers: [
			{ name: 'offset', options: { offset: [0, menuGap] } },
			{ name: 'flip', options: { padding: viewportPadding } },
			{ name: 'preventOverflow', options: { padding: viewportPadding } },
			{
				name: 'selectSize',
				enabled: true,
				phase: 'beforeRead',
				fn({ state }) {
					const rect = wrapper.getBoundingClientRect();
					const below = document.documentElement.clientHeight - rect.bottom;
					const room = Math.max(rect.top, below) - menuGap - viewportPadding;
					popup.style.setProperty('--select-trigger-width', rect.width + 'px');
					popup.style.setProperty('--select-menu-room', Math.max(room, 0) + 'px');
					state.rects.popper.width = popup.offsetWidth;
					state.rects.popper.height = popup.offsetHeight;
				},
			},
		],
	});
}

function normalizeSearch(text) {
	return text.normalize('NFD').toLocaleLowerCase().replace(/\p{M}/gu, '')
		.replace(/[’‘ʻʼ']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function enhance(select) {
	const wrapper = select.parentElement;
	const hadFocus = select === document.activeElement;
	const id = 'morph-select-' + ++nextId;
	const trigger = document.createElement('button');
	const value = document.createElement('span');
	const popup = document.createElement('span');
	const list = document.createElement('span');
	const searchLabel = select.dataset.selectSearch;
	const search = searchLabel ? document.createElement('input') : null;
	const empty = search ? document.createElement('span') : null;
	trigger.id = id;
	trigger.type = 'button';
	trigger.className = 'select__control';
	trigger.tabIndex = select.tabIndex;
	trigger.setAttribute('role', 'combobox');
	trigger.setAttribute('aria-expanded', 'false');
	trigger.setAttribute('aria-controls', id + '-list');
	value.className = 'select__value';
	trigger.append(value);
	list.id = id + '-list';
	list.className = 'select__list';
	list.setAttribute('role', 'listbox');
	popup.className = 'dropdown select__popup';
	popup.hidden = true;
	popup.append(list);
	if (search) {
		const field = document.createElement('span');
		field.className = 'input-text select__search';
		search.className = 'input-text__input';
		search.type = 'search';
		search.autocomplete = 'off';
		search.tabIndex = -1;
		search.placeholder = searchLabel;
		search.setAttribute('aria-label', searchLabel);
		search.setAttribute('role', 'combobox');
		search.setAttribute('aria-autocomplete', 'list');
		search.setAttribute('aria-controls', list.id);
		search.setAttribute('aria-expanded', 'false');
		field.append(search);
		empty.className = 'select__empty';
		empty.setAttribute('role', 'status');
		popup.prepend(field);
		popup.append(empty);
	}

	const labelIds = Array.from(select.labels, (label, index) => {
		label.id ||= id + '-label-' + index;
		label.htmlFor = id;
		return label.id;
	}).join(' ');
	let popper, active;
	let choices = [], typed = '', lastKey = 0;
	const availableChoices = () => choices.filter(choice => !choice.disabled && !choice.row.hidden);

	function sync() {
		const selected = select.selectedOptions[0];
		value.textContent = selected?.label ?? '';
		trigger.disabled = select.disabled || !select.options.length;
		const labelledBy = select.getAttribute('aria-labelledby') || labelIds;
		for (const element of [trigger, list]) {
			reflect(element, 'aria-labelledby', labelledBy);
			reflect(element, 'aria-label', select.getAttribute('aria-label'));
		}
		reflect(trigger, 'aria-describedby', select.getAttribute('aria-describedby'));
		reflect(trigger, 'aria-invalid', select.getAttribute('aria-invalid'));
		reflect(trigger, 'aria-required', select.required ? 'true' : null);
		for (const choice of choices) {
			choice.row.setAttribute('aria-selected', String(choice.option === selected));
		}
		if (trigger.disabled) close();
	}

	function addOption(option, container) {
		if (option.hidden) return;
		const row = document.createElement('span');
		row.className = 'select__option';
		row.id = list.id + '-option-' + choices.length;
		row.dataset.option = choices.length;
		row.setAttribute('role', 'option');
		row.setAttribute('aria-selected', String(option.selected));
		const disabled = option.matches(':disabled');
		if (disabled) row.setAttribute('aria-disabled', 'true');
		const detail = option.dataset.selectDetail;
		if (detail) {
			const label = document.createElement('span');
			const description = document.createElement('span');
			label.textContent = option.label;
			description.className = 'select__option-detail';
			description.textContent = detail;
			label.append(description);
			row.append(label);
		} else row.textContent = option.label;
		choices.push({ row, option, disabled, searchText: search ? normalizeSearch(`${option.label} ${detail || ''}`) : '' });
		container.append(row);
	}

	function buildList() {
		choices = [];
		list.replaceChildren();
		for (const child of select.children) {
			if (child.tagName === 'OPTION') addOption(child, list);
			if (child.tagName !== 'OPTGROUP' || child.hidden) continue;
			const group = document.createElement('span');
			group.className = 'select__group';
			group.setAttribute('role', 'group');
			group.setAttribute('aria-label', child.label);
			const name = document.createElement('span');
			name.className = 'select__group-label';
			name.setAttribute('aria-hidden', 'true');
			name.textContent = child.label;
			group.append(name);
			for (const option of child.children) addOption(option, group);
			list.append(group);
		}
	}

	function revealActive() {
		if (!active) return;
		const option = active.row.getBoundingClientRect();
		const top = list.getBoundingClientRect().top + list.clientTop;
		const bottom = top + list.clientHeight;
		if (option.top < top) list.scrollTop += option.top - top;
		else if (option.bottom > bottom) list.scrollTop += option.bottom - bottom;
	}

	function highlight(choice) {
		active?.row.removeAttribute('data-active');
		active = choice;
		reflect(search || trigger, 'aria-activedescendant', active?.row.id);
		active?.row.setAttribute('data-active', '');
		revealActive();
	}

	function filterOptions() {
		const terms = normalizeSearch(search.value).split(' ');
		for (const choice of choices) choice.row.hidden = !terms.every(term => choice.searchText.includes(term));
		for (const group of list.querySelectorAll('.select__group')) {
			group.hidden = !group.querySelector('.select__option:not([hidden])');
		}
		empty.textContent = choices.some(choice => !choice.row.hidden) ? '' : select.dataset.selectEmpty || 'No results';
		list.scrollTop = 0;
		const available = availableChoices();
		highlight(available.find(choice => choice.option.selected) || available[0]);
		popper.update().then(revealActive);
	}

	function show() {
		if (trigger.matches(':disabled')) return;
		openMenu?.close();
		buildList();
		if (!choices.length) return;
		openMenu = { wrapper, close };
		popup.hidden = false;
		popup.setAttribute('data-show', '');
		trigger.setAttribute('aria-expanded', 'true');
		if (search) {
			search.value = '';
			empty.textContent = '';
			search.setAttribute('aria-expanded', 'true');
		}
		popper = positionPopup(wrapper, popup);
		(search || trigger).focus({ preventScroll: true });
		const available = availableChoices();
		highlight(available.find(choice => choice.option.selected) || available[0]);
		popper.update().then(revealActive);
	}

	function close(restoreFocus = false) {
		if (popup.hidden) return;
		if (restoreFocus && search) trigger.focus({ preventScroll: true });
		highlight(undefined);
		popup.hidden = true;
		popup.removeAttribute('data-show');
		trigger.setAttribute('aria-expanded', 'false');
		search?.setAttribute('aria-expanded', 'false');
		popper?.destroy();
		popper = undefined;
		typed = '';
		if (openMenu?.wrapper === wrapper) openMenu = undefined;
	}

	function choose(choice) {
		if (!choice || choice.option.matches(':disabled') || !select.contains(choice.option)) return;
		const changed = !choice.option.selected;
		choice.option.selected = true;
		if (select.validity.valid) select.removeAttribute('aria-invalid');
		close(true);
		sync();
		if (changed) {
			triggerInputEvent(select);
			triggerChangeEvent(select);
		}
	}

	function keydown(event) {
		const { key, altKey } = event;
		if (event.ctrlKey || event.metaKey || event.isComposing) return;
		if (key === 'Tab') {
			close(true);
			return;
		}
		if (key === 'Escape') {
			if (popup.hidden) return;
			event.preventDefault();
			event.stopPropagation();
			close(true);
			return;
		}
		const editing = event.target === search;
		const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[key];
		const confirm = key === 'Enter' || (!editing && key === ' ');
		const printable = !editing && key.length === 1 && !confirm && !altKey;
		const edge = !editing && (key === 'Home' || key === 'End');
		if (!step && !confirm && !printable && !edge) return;
		event.preventDefault();
		const wasOpen = !popup.hidden;
		if (!wasOpen) show();
		if (popup.hidden) return;
		if ((confirm || (altKey && key === 'ArrowUp')) && wasOpen) {
			if (active) choose(active);
			else if (!search) close();
			return;
		}
		if (confirm || altKey || (!wasOpen && key === 'ArrowDown')) return;
		if (printable && search) {
			search.value += key;
			filterOptions();
			return;
		}

		const available = availableChoices();
		const current = Math.max(0, available.indexOf(active));
		if (printable) {
			const time = performance.now();
			typed = (time - lastKey < 600 ? typed : '') + key.toLocaleLowerCase();
			lastKey = time;
			const repeated = Array.from(typed).every(character => character === typed[0]);
			const ordered = repeated ? available.slice(current + 1).concat(available.slice(0, current + 1)) : available;
			const match = ordered.find(choice => choice.option.label.toLocaleLowerCase().startsWith(repeated ? typed[0] : typed));
			if (match) highlight(match);
		} else if (key === 'Home' || (!wasOpen && key === 'ArrowUp')) {
			highlight(available[0]);
		} else if (key === 'End') {
			highlight(available[available.length - 1]);
		} else {
			highlight(available[Math.min(available.length - 1, Math.max(0, current + step))]);
		}
	}

	trigger.addEventListener('keydown', keydown);
	trigger.addEventListener('click', () => popup.hidden ? show() : close());
	trigger.addEventListener('focus', sync);
	if (search) {
		search.addEventListener('keydown', keydown);
		search.addEventListener('input', event => {
			event.stopPropagation();
			if (!popup.hidden) filterOptions();
		});
		search.addEventListener('change', event => event.stopPropagation());
	}
	list.addEventListener('mousedown', event => {
		// Keep focus on the combobox while clicking an option.
		if (event.target.closest('[role="option"]')) event.preventDefault();
	});
	list.addEventListener('click', event => choose(choices[event.target.closest('[data-option]')?.dataset.option]));
	for (const event of ['input', 'change', 'morph:select-sync']) select.addEventListener(event, sync);
	select.addEventListener('invalid', event => {
		event.preventDefault();
		select.setAttribute('aria-invalid', 'true');
		sync();
		if (!select.form || Array.from(select.form.elements).find(field => field.matches(':invalid') && field.willValidate) === select) {
			trigger.focus();
		}
	});

	controls.set(select, sync);
	wrapper.append(trigger, popup);
	wrapper.setAttribute('data-select-enhanced', '');
	select.setAttribute('aria-hidden', 'true');
	sync();
	if (hadFocus) trigger.focus({ preventScroll: true });
}

function reflect(element, attribute, value) {
	if (value) element.setAttribute(attribute, value);
	else element.removeAttribute(attribute);
}

export function initSelects() {
	function register(select) {
		if (!controls.has(select) && select.size <= 1) enhance(select);
	}

	document.querySelectorAll(selector).forEach(register);
	new MutationObserver(records => {
		const changed = new Set();
		const optionsChanged = new Set();
		for (const record of records) {
			const element = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
			const select = element?.closest(selector);
			if (select) {
				changed.add(select);
				if (element !== select || record.type === 'childList') optionsChanged.add(select);
			}
			for (const node of record.addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(selector)) register(node);
				node.querySelectorAll(selector).forEach(register);
			}
		}
		if (openMenu && !openMenu.wrapper.isConnected) openMenu.close();
		for (const select of changed) {
			if (optionsChanged.has(select) && openMenu?.wrapper === select.parentElement) openMenu.close();
			controls.get(select)?.();
		}
	}).observe(document.body, {
		childList: true,
		subtree: true,
		characterData: true,
		attributes: true,
		attributeFilter: ['disabled', 'required', 'selected', 'value', 'label', 'hidden', 'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-invalid'],
	});

	function closeOutside(event) {
		if (openMenu && !openMenu.wrapper.contains(event.target)) openMenu.close();
	}
	document.addEventListener('pointerdown', closeOutside);
	document.addEventListener('focusin', closeOutside);
	document.addEventListener('reset', event => {
		requestAnimationFrame(() => event.target.querySelectorAll(selector).forEach(select => controls.get(select)?.()));
	});
}
