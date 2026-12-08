/**
 * Every shortcut of the drive view, for the start screen's Keys tab. Where they are handled:
 * handleKeydown in routes/drive/+page.svelte (Tab, H, Esc, R, P, V, U, X), the keyboard store
 * (W A S D, Space) and the camera view (1-4, scroll, 0).
 */
export const DRIVE_KEYS: [string, string][] = [
	['W', 'Throttle'],
	['S', 'Reverse'],
	['A / D', 'Steer'],
	['Space', 'Brake'],
	['R', 'Respawn'],
	['1-4', 'Camera'],
	['Tab', 'Next camera'],
	['P', 'Place object'],
	['V', 'V2X signal'],
	['U', 'Undo'],
	['X', 'Scenarios'],
	['H', 'Hide HUD'],
	['Esc', 'End drive'],
	['Scroll', 'Zoom (bird view)'],
	['0', 'Zoom reset']
];

/** Keys that mean the driver has started: the hints over the road fade at the first one. */
export const DRIVING_KEYS = new Set(['w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
