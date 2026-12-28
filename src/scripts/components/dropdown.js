/**
 * Dropdown Component
 *
 * Simple dropdown initialization with Popper.js
 *
 * @package Morph
 * @since 0.0.1
 */

import { createPopper } from '@popperjs/core';

const selector = '[data-dropdown-target]';

/**
 * Initialize dropdowns, including those rendered after page load.
 * Panels with data-dropdown-keep-open stay open when clicked inside.
 */
export function initDropdowns() {
	const dropdowns = new Map();

	function close({ trigger, target }) {
		target.removeAttribute('data-show');
		trigger.setAttribute('aria-expanded', 'false');
	}

	function register(trigger) {
		if (dropdowns.has(trigger) || trigger.disabled || trigger.hasAttribute('disabled')) {
			return;
		}

		const targetId = trigger.getAttribute('data-dropdown-target');
		if (!targetId) {
			console.warn('Dropdown trigger missing data-dropdown-target attribute:', trigger);
			return;
		}

		const target = document.getElementById(targetId);
		if (!target) {
			console.warn(`Dropdown element with id "${targetId}" not found`);
			return;
		}

		// Get placement and offset from data attributes or use defaults
		const placement = trigger.getAttribute('data-dropdown-placement') || 'bottom-start';
		const offsetAttr = trigger.getAttribute('data-dropdown-offset');
		const offset = offsetAttr ? parseOffset(offsetAttr) : [0, 8];

		// Create Popper instance
		const popperInstance = createPopper(trigger, target, {
			placement: placement,
			modifiers: [
				{
					name: 'offset',
					options: { offset },
				},
				{
					name: 'flip',
					enabled: false,
				},
				{
					name: 'sameWidth',
					enabled: true,
					phase: 'beforeWrite',
					requires: ['computeStyles'],
					fn: ({ state }) => {
						state.styles.popper.minWidth = `${state.rects.reference.width}px`;
					},
					effect: ({ state }) => {
						state.elements.popper.style.minWidth = `${state.elements.reference.offsetWidth}px`;
					},
				},
			],
		});

		trigger.setAttribute('aria-controls', targetId);
		trigger.setAttribute('aria-expanded', String(target.hasAttribute('data-show')));
		dropdowns.set(trigger, { trigger, target, popperInstance });
	}

	document.querySelectorAll(selector).forEach(register);
	new MutationObserver((records) => {
		for (const [trigger, { target, popperInstance }] of dropdowns) {
			if (!trigger.isConnected || !target.isConnected) {
				popperInstance.destroy();
				dropdowns.delete(trigger);
			}
		}
		for (const record of records) {
			for (const node of record.addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE || !node.isConnected) continue;
				if (node.matches(selector)) register(node);
				node.querySelectorAll(selector).forEach(register);
			}
		}
	}).observe(document.body, { childList: true, subtree: true });

	document.addEventListener('keydown', (event) => {
		if (event.key !== 'Escape') return;
		for (const dropdown of dropdowns.values()) {
			if (!dropdown.target.hasAttribute('data-show')) continue;
			close(dropdown);
			dropdown.trigger.focus();
		}
	});

	document.addEventListener('focusin', (event) => {
		for (const dropdown of dropdowns.values()) {
			const { trigger, target } = dropdown;
			if (target.hasAttribute('data-show') && !target.contains(event.target) && !trigger.contains(event.target)) {
				close(dropdown);
			}
		}
	});

	document.addEventListener('click', (event) => {
		const path = event.composedPath();
		const clicked = dropdowns.get(path.find(node => dropdowns.has(node)));
		for (const dropdown of dropdowns.values()) {
			const { target, popperInstance } = dropdown;
			if (dropdown === clicked || !target.hasAttribute('data-show')) continue;
			if (target.hasAttribute('data-dropdown-keep-open') && path.includes(target)) {
				popperInstance.update();
				continue;
			}
			close(dropdown);
		}
		if (!clicked) return;

		const { trigger, target, popperInstance } = clicked;
		if (trigger.disabled || trigger.hasAttribute('disabled')) return;
		if (target.hasAttribute('data-show')) {
			close(clicked);
			return;
		}
		target.setAttribute('data-show', '');
		trigger.setAttribute('aria-expanded', 'true');
		popperInstance.update();
	});
}

/**
 * Parse offset from string "x,y"
 *
 * @param {string} offsetString - Offset string like "0,8"
 * @returns {Array|null} Offset array [x, y] or null
 */
function parseOffset(offsetString) {
	if (!offsetString) return null;
	const parts = offsetString.split(',').map((v) => parseInt(v.trim()));
	return parts.length === 2 ? parts : null;
}
