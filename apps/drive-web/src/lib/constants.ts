export const MAP_CENTER = { lat: 37.915, lon: -122.335 };

export const DEFAULT_ZOOM = 16;

export const POLL_INTERVAL = 3000; // ms - how often to poll state.json

export const MAP_STYLE_URL =
	'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

// ── Drive Mode Constants ──

export const GAMEPAD_DEADZONE = 0.005;

// Logitech G923 (046d:c266) — 10 axes, 25 buttons
// Axis 0 = steering, Axis 1 = brake, Axis 2 = gas, Axis 3 = clutch
// Pedals rest at +1.0 and travel toward -1.0 when pressed; hardcoded so input
// works at spawn without waiting on a sweep-detection window.
export const DEFAULT_CALIBRATION = {
	steerAxis: 0,
	gasAxis: 2,
	brakeAxis: 1,
	steerInverted: false,
	gasInverted: false,
	brakeInverted: false,
	gasRest: 1.0,
	brakeRest: 1.0,
};

export const CAMERA_VIEWS = [
	{ id: 'chase', label: 'Chase', key: '1' },
	{ id: 'hood', label: 'Hood', key: '2' },
	{ id: 'bird', label: "Bird's Eye", key: '3' },
	{ id: 'free', label: 'Free Look', key: '4' },
] as const;
