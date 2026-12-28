/**
 * Tooltip Component
 *
 * Simple tooltip initialization with Popper.js
 *
 * @package Morph
 * @since 0.0.1
 */

import { createPopper } from '@popperjs/core';

/**
 * Initialize all tooltips
 */
export function initTooltips(root = document) {
	const triggers = root.querySelectorAll('[data-tooltip-target]');
	const cleanup = [];

	triggers.forEach((trigger) => {
		if (trigger.disabled || trigger.hasAttribute('disabled')) {
			return;
		}

		const targetId = trigger.getAttribute('data-tooltip-target');
		if (!targetId) {
			console.warn('Tooltip trigger missing data-tooltip-target attribute:', trigger);
			return;
		}

		const target = document.getElementById(targetId);
		if (!target) {
			console.warn(`Tooltip element with id "${targetId}" not found`);
			return;
		}

		// Get placement and offset from data attributes or use defaults
		const placement = trigger.getAttribute('data-tooltip-placement') || 'top';
		const offsetAttr = trigger.getAttribute('data-tooltip-offset');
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
					name: 'preventOverflow',
					options: {
						padding: 8,
						boundary: 'clippingParents',
					},
				},
				{
					name: 'flip',
					options: {
						fallbackPlacements: ['top', 'bottom', 'left', 'right'],
						padding: 8,
					},
				},
			],
		});

		// Show tooltip
		const show = () => {
			target.setAttribute('data-show', '');
			popperInstance.update();
		};

		// Hide tooltip
		const hide = () => {
			target.removeAttribute('data-show');
		};

		// Bind events
		const listeners = new AbortController();
		const options = { signal: listeners.signal };
		trigger.addEventListener('mouseenter', show, options);
		trigger.addEventListener('focus', show, options);
		trigger.addEventListener('mouseleave', hide, options);
		trigger.addEventListener('blur', hide, options);
		trigger.addEventListener('keydown', event => {
			if (event.key === 'Escape') hide();
		}, options);
		cleanup.push(() => {
			listeners.abort();
			popperInstance.destroy();
			hide();
		});
	});

	if (root === document) console.log(`✅ Initialized ${triggers.length} tooltip(s)`);
	return () => cleanup.forEach(dispose => dispose());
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
