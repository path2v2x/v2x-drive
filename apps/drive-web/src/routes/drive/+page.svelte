<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import type { CameraView, DriveMapId, DriveMapOption, SpawnableObject, VoicesSlot } from '$lib/types';

	import {
		gamepadConnected,
		calibrated,
		normalizedInput,
		startPolling,
		stopPolling,
		applyDefaultRests,
	} from '$lib/stores/gamepad';

	import {
		keyboardActive,
		keyboardInput,
		startKeyboardInput,
		stopKeyboardInput,
	} from '$lib/stores/keyboard';

	import {
		driveConnected,
		sessionState,
		telemetry,
		lastError,
		objectsCount,
		vehicleList,
		driveMaps,
		currentDriveMap,
		mapSwitching,
		spawnableObjects,
		placedCount,
		scenarioList,
		v2xSignalCount,
		dynamicActors,
		connect,
		disconnect,
		startSession,
		voicesSlots,
		voicesSlotsInfo,
		egoVoicesRole,
		requestVoicesSlots,
		sendControl,
		switchCamera,
		zoomCamera,
		resetCameraZoom,
		birdAltitude,
		endSession,
		respawnVehicle,
		clearNonEgoVehicles,
		requestVehicles,
		requestMaps,
		requestObjects,
		requestScenarios,
		saveScenario,
		loadScenario,
		deleteScenario,
		spawnObject,
		spawnDynamicActor,
		despawnDynamicActor,
		undoPlace,
		undoV2xSignal,
		setOnFrame,
		clientFps,
		setDriveMap,
	} from '$lib/stores/driveSocket';

	import CalibrationWizard from '$lib/components/CalibrationWizard.svelte';
	import CameraViewComponent from '$lib/components/CameraView.svelte';
	import HudOverlay from '$lib/components/HudOverlay.svelte';
	import ActorLabels from '$lib/components/ActorLabels.svelte';
	import DrivingHud from '$lib/components/DrivingHud.svelte';
	import ControlBar from '$lib/components/ControlBar.svelte';
	import type { ControlSection } from '$lib/components/ControlBar.svelte';
	import type { RailItem } from '$lib/types';
	import { isTypingTarget } from '$lib/inputGate';
	import V2xToast from '$lib/components/V2xToast.svelte';
	import V2xSignalPlacer from '$lib/components/V2xSignalPlacer.svelte';
	import V2xZoneEditor from '$lib/components/V2xZoneEditor.svelte';
	import DriveMiniMap from '$lib/components/DriveMiniMap.svelte';
	import WeatherPanel from '$lib/components/WeatherPanel.svelte';
	import TrafficPanel from '$lib/components/TrafficPanel.svelte';
	import TrajectoryPanel from '$lib/components/TrajectoryPanel.svelte';
	import TeleportPanel from '$lib/components/TeleportPanel.svelte';
	import PacketLogPanel from '$lib/components/PacketLogPanel.svelte';
	import V2xPerspectivePanel from '$lib/components/V2xPerspectivePanel.svelte';
	import V2xMessagesPanel from '$lib/components/V2xMessagesPanel.svelte';
	import V2xVehiclePanel from '$lib/components/V2xVehiclePanel.svelte';
	import CameraSettingsPanel from '$lib/components/CameraSettingsPanel.svelte';
	import ScenarioPicker from '$lib/components/ScenarioPicker.svelte';
	import DriveLobby from '$lib/components/DriveLobby.svelte';
	import LoadingScreen from '$lib/components/LoadingScreen.svelte';
	import KeyHints from '$lib/components/KeyHints.svelte';
	import { DRIVING_KEYS } from '$lib/driveKeys';
	import { checkZoneProximity, resetZoneProximity, clearZones } from '$lib/stores/v2xZones';
	import { v2xZones } from '$lib/stores/v2xZones';
	import { checkActorGeofenceProximity, resetActorGeofenceProximity } from '$lib/stores/actorGeofences';
	import { syncV2xZones } from '$lib/stores/driveSocket';
	import { shouldSyncZone } from '$lib/zoneRules';
	import { fetchMapDataFull, type MapDataResponse } from '$lib/api';
	import { loadRuntimeConfig, resolveWsUrl } from '$lib/runtime-config';

	type InputMode = 'wheel' | 'keyboard';

	let showCalibration = $state(false);
	let activeCamera = $state<CameraView>('chase');
	let controlLoopId = $state<number | null>(null);
	let inputMode = $state<InputMode>('keyboard');
	let cameraViewRef = $state<CameraViewComponent | null>(null);
	let driveWsUrl = $state('');
	let selectedVehicle = $state('vehicle.tesla.model3');
	// Publish the ego to VOICES under a scenario slot (PATH-BG-5 by default); remembered per browser.
	const VOICES_STORAGE_KEY = 'v2x-drive:voices';
	function loadVoicesPref(): { enabled: boolean; slot: string } {
		try {
			const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(VOICES_STORAGE_KEY);
			const parsed = raw ? (JSON.parse(raw) as { enabled?: boolean; slot?: string }) : {};
			return { enabled: Boolean(parsed.enabled), slot: typeof parsed.slot === 'string' ? parsed.slot : '' };
		} catch {
			return { enabled: false, slot: '' };
		}
	}
	const voicesPref = loadVoicesPref();
	let voicesEnabled = $state(voicesPref.enabled);
	let voicesSlot = $state(voicesPref.slot);
	function voicesSlotLabel(s: VoicesSlot): string {
		switch (s.state) {
			case 'free':
				return 'free';
			case 'kept':
				return 'your parked car';
			case 'session':
				return 'in use by another browser';
			case 'fleet':
				return 'in use by the fleet';
			default:
				return s.emergency ? 'taken by the DT manual car' : 'taken by background traffic';
		}
	}
	let showObjectPlacer = $state(false);
	let showV2xPlacer = $state(false);
	let objectFilter = $state('');
	let actorSpawnMode = $state<'static' | 'autopilot'>('static');
	let geofenceRadiusM = $state(35);
	let dynamicActorMessage = $state('Moving emergency vehicle geofence active');
	let selectedScenario = $state('');
	let lastLoadedScenarioFile = $state('');
	let showSaveDialog = $state(false);
	let scenarioName = $state('');
	let showZoneEditor = $state(false);
	let showWeatherPanel = $state(false);
	let showTrafficPanel = $state(false);
	let showCameraPanel = $state(false);
	let showTrajectoryPanel = $state(false);
	let showTeleportPanel = $state(false);
	let showPacketPanel = $state(false);
	let showFleetPanel = $state(false);
	// Driving HUD: the pygame-style column with side rails (default) or the classic overlay (?hud=classic).
	let hudMode = $state<'pygame' | 'classic'>('pygame');
	let hudVisible = $state(true);
	$effect(() => {
		if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('hud') === 'classic') {
			hudMode = 'classic';
		}
	});
	let hudWidth = $derived(hudMode === 'pygame' && hudVisible ? '300px' : '0px');
	let railWidth = $derived(hudMode === 'pygame' && hudVisible ? '300px' : '0px');
	// Coming back from the editor: start the next drive near its camera (?x=&y=&yaw=).
	let pendingSpawn = $state<{ x: number; y: number; yaw?: number } | null>(null);
	let showXoscPicker = $state(false);

	// Split-panel width for the right-side map (px). Persisted in localStorage.
	const MAP_WIDTH_MIN = 260;
	const MAP_WIDTH_MAX = 900;
	const MAP_WIDTH_STORAGE_KEY = 'drive-map-panel-width';
	function loadStoredMapWidth(): number | null {
		if (typeof localStorage === 'undefined') return null;
		const raw = localStorage.getItem(MAP_WIDTH_STORAGE_KEY);
		const n = raw ? parseInt(raw, 10) : NaN;
		return Number.isFinite(n) ? n : null;
	}
	let mapPanelWidth = $state<number>(loadStoredMapWidth() ?? 500);
	let dragging = $state(false);

	type MapMode = 'panel' | 'overlay';
	const MAP_MODE_STORAGE_KEY = 'drive-map-mode';
	function loadStoredMapMode(): MapMode {
		// Default is the floating mini-map (overlay); the full right-side panel
		// only when the user explicitly toggled to it (persisted preference).
		if (typeof localStorage === 'undefined') return 'overlay';
		return localStorage.getItem(MAP_MODE_STORAGE_KEY) === 'panel' ? 'panel' : 'overlay';
	}
	let mapMode = $state<MapMode>(loadStoredMapMode());
	function toggleMapMode() {
		mapMode = mapMode === 'panel' ? 'overlay' : 'panel';
		try { localStorage.setItem(MAP_MODE_STORAGE_KEY, mapMode); } catch { /* storage full */ }
	}

	function clampMapWidth(w: number): number {
		const max = typeof window !== 'undefined'
			? Math.min(MAP_WIDTH_MAX, Math.floor(window.innerWidth * 0.75))
			: MAP_WIDTH_MAX;
		return Math.max(MAP_WIDTH_MIN, Math.min(max, w));
	}

	function handleDividerDown(e: PointerEvent) {
		e.preventDefault();
		dragging = true;
		document.body.style.cursor = 'col-resize';
		document.body.style.userSelect = 'none';
		const move = (ev: PointerEvent) => {
			mapPanelWidth = clampMapWidth(window.innerWidth - ev.clientX);
		};
		const up = () => {
			dragging = false;
			document.body.style.cursor = '';
			document.body.style.userSelect = '';
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', up);
			try { localStorage.setItem(MAP_WIDTH_STORAGE_KEY, String(mapPanelWidth)); } catch { /* storage full */ }
		};
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', up);
	}
	let mapData = $state<MapDataResponse | null>(null);
	let numZones = $derived($v2xZones.length);

	let vehicles = $derived($vehicleList);
	let maps: DriveMapOption[] = $derived($driveMaps.length > 0 ? $driveMaps : [
		{ id: 'richmond', label: 'Richmond', map_name: 'Richmond_Field_Station_Richmond_CA' },
		{ id: 'san_ramon', label: 'San Ramon', map_name: 'San_Ramon_P1_Roads' },
	]);
	let selectedMap: DriveMapId = $derived($currentDriveMap ?? 'richmond');
	let objects = $derived($spawnableObjects);
	let scenarios = $derived($scenarioList);
	let numPlaced = $derived($placedCount);
	let numV2xSignals = $derived($v2xSignalCount);
	let activeDynamicActors = $derived($dynamicActors);
	let filteredObjects = $derived(
		objects.filter(o =>
			objectFilter === '' ||
			o.name.toLowerCase().includes(objectFilter.toLowerCase()) ||
			o.id.toLowerCase().includes(objectFilter.toLowerCase())
		)
	);

	async function refreshMapData() {
		try {
			mapData = await fetchMapDataFull();
		} catch {
			console.warn('Failed to load map data for mini-map');
		}
	}

	function handleMapSwitch(id: DriveMapId) {
		if (id === selectedMap || $mapSwitching || !canSwitchMap) return;
		selectedScenario = '';
		lastLoadedScenarioFile = '';
		clearZones();
		mapData = null;
		setDriveMap(id);
	}

	let connected = $derived($driveConnected);
	// Do not name this value `state`: Svelte's type checker then interprets the
	// `$state` rune above as an auto-subscription to the local value.
	let driveState = $derived($sessionState);

	// VOICES slots: refresh while the lobby is open so the picker shows who holds what.
	$effect(() => {
		if (!$driveConnected || (driveState !== 'idle' && driveState !== 'connecting')) return;
		requestVoicesSlots();
		const timer = setInterval(requestVoicesSlots, 5000);
		return () => clearInterval(timer);
	});
	$effect(() => {
		if (!voicesSlot && $voicesSlotsInfo.default) voicesSlot = $voicesSlotsInfo.default;
	});
	$effect(() => {
		const pref = JSON.stringify({ enabled: voicesEnabled, slot: voicesSlot });
		try {
			localStorage.setItem(VOICES_STORAGE_KEY, pref);
		} catch {
			/* storage unavailable */
		}
	});
	let voicesChoice = $derived($voicesSlots.find((s) => s.name === voicesSlot) ?? null);
	let voicesBlocked = $derived(
		voicesEnabled && voicesChoice !== null && !(voicesChoice.state === 'free' || voicesChoice.state === 'kept')
	);
	let voicesHint = $derived(
		!voicesEnabled
			? 'Local only: the car is invisible to the VOICES network.'
			: voicesChoice === null
				? 'Pick the scenario slot the car publishes under.'
				: voicesBlocked
					? `${voicesChoice.name} is ${voicesSlotLabel(voicesChoice)}; choose another slot.`
					: voicesChoice.state === 'kept'
						? `Your parked car under ${voicesChoice.name} is used again; the DT adapter keeps publishing it.`
						: `The car carries ${voicesChoice.name} and the DT adapter publishes its BSMs. Ending the session parks it instead of destroying it.`
	);
	let currentTelemetry = $derived($telemetry);
	let gamepad = $derived($gamepadConnected);
	let isCalibrated = $derived($calibrated);
	let wheelReady = $derived(inputMode === 'keyboard' || isCalibrated);
	let error = $derived($lastError);
	let canSwitchMap = $derived(driveState === 'idle' || driveState === 'connecting');

	// The browser's default car (vehicle.tesla.model3) is not in every CARLA build: start on one the server has.
	$effect(() => {
		if (vehicles.length > 0 && !vehicles.some((v) => v.id === selectedVehicle)) {
			selectedVehicle = (vehicles.find((v) => v.id === 'vehicle.lincoln.mkz') ?? vehicles[0]).id;
		}
	});

	// The main keys float over the road when a keyboard drive starts, until the first drive key or 8 s.
	let showKeyHints = $state(false);
	$effect(() => {
		if (driveState !== 'driving' || inputMode !== 'keyboard') return;
		showKeyHints = true;
		const timer = setTimeout(() => { showKeyHints = false; }, 8000);
		return () => { clearTimeout(timer); showKeyHints = false; };
	});

	$effect(() => {
		if ($sessionState === 'driving') {
			startControlLoop();
		} else {
			showTeleportPanel = false;
		}
	});

	function cleanupSession() {
		stopControlLoop();
		stopPolling();
		stopKeyboardInput();
		setOnFrame(null);
		resetActorGeofenceProximity();
		if (driveState === 'driving' || driveState === 'ready' || driveState === 'reconstructing') {
			endSession();
		}
		disconnect();
	}

	// Request vehicle list and scenarios once connected
	$effect(() => {
		if ($driveConnected && $vehicleList.length === 0) {
			requestMaps();
			requestVehicles();
			requestScenarios();
		}
	});

	let lastMapDataRefresh = $state('');
	$effect(() => {
		const mapId = $currentDriveMap;
		if (!mapId || mapId === lastMapDataRefresh) return;
		lastMapDataRefresh = mapId;
		void refreshMapData();
	});

	onMount(async () => {
		startPolling();
		startKeyboardInput();
		if (typeof window !== 'undefined') {
			const params = new URLSearchParams(window.location.search);
			const x = Number(params.get('x'));
			const y = Number(params.get('y'));
			if (params.has('x') && params.has('y') && Number.isFinite(x) && Number.isFinite(y)) {
				const yaw = Number(params.get('yaw'));
				pendingSpawn = { x, y, ...(params.has('yaw') && Number.isFinite(yaw) ? { yaw } : {}) };
			}
		}
		const config = await loadRuntimeConfig();
		driveWsUrl = resolveWsUrl(config.wsUrl);
		if (driveWsUrl) connect(driveWsUrl);

		setOnFrame((blob: Blob) => {
			if (cameraViewRef) {
				cameraViewRef.pushFrame(blob);
			}
		});

		await refreshMapData();
	});

	onDestroy(() => {
		cleanupSession();
	});

	// Load scenario zones immediately at idle when user selects one.
	// Server responds with zones (and no object spawn because no active session).
	$effect(() => {
		if (!$driveConnected || !selectedScenario) return;
		if (selectedScenario === lastLoadedScenarioFile) return;
		lastLoadedScenarioFile = selectedScenario;
		loadScenario(selectedScenario);
	});

	// Re-load scenario once driving so the server spawns the scenario's CARLA objects.
	$effect(() => {
		if ($sessionState === 'driving' && selectedScenario) {
			loadScenario(selectedScenario);
		}
	});

	function handleQuickStart() {
		// Wheel without prior calibration: apply G923 defaults so input works
		// immediately. Wizard remains available via the "Calibrate Wheel" button.
		if (inputMode === 'wheel' && !isCalibrated) {
			applyDefaultRests();
		}
		const now = new Date();
		const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
		startSession(oneHourAgo.toISOString(), now.toISOString(), selectedVehicle, voicesEnabled ? voicesSlot : '', pendingSpawn ?? undefined);
		pendingSpawn = null;
	}

	function handleSaveScenario() {
		const name = scenarioName.trim();
		if (!name) return;
		saveScenario(name, $v2xZones);
		scenarioName = '';
		showSaveDialog = false;
	}

	function handleDeleteScenario(file: string) {
		if (!file) return;
		if (!confirm('Delete this scenario? This cannot be undone.')) return;
		deleteScenario(file);
		if (selectedScenario === file) {
			selectedScenario = '';
			lastLoadedScenarioFile = '';
		}
	}

	function handleNewScenario() {
		// Clear selection and zones so user starts with a blank slate.
		selectedScenario = '';
		lastLoadedScenarioFile = '';
		clearZones();
	}

	function clampGeofenceRadius(value: number): number {
		if (!Number.isFinite(value)) return 35;
		return Math.max(5, Math.min(250, value));
	}

	function spawnFromActorPanel(obj: SpawnableObject): void {
		if (actorSpawnMode === 'static') {
			spawnObject(obj.id);
			return;
		}

		if (obj.category !== 'vehicle') {
			lastError.set('Autopilot mode only supports vehicles. Switch to Static mode to place props.');
			return;
		}

		const radius = clampGeofenceRadius(geofenceRadiusM);
		geofenceRadiusM = radius;
		spawnDynamicActor(obj.id, radius, dynamicActorMessage.trim());
	}

	// V2X zone proximity check — runs on every telemetry update during driving
	$effect(() => {
		if ($sessionState !== 'driving' || !mapData?.geo_ref) return;
		const t = $telemetry;
		checkZoneProximity(
			t.pos[0], t.pos[1],
			mapData.geo_ref.origin_lat, mapData.geo_ref.origin_lon
		);
	});

	// Moving actor geofence proximity uses CARLA coordinates and does not need map data.
	$effect(() => {
		if ($sessionState !== 'driving') return;
		const t = $telemetry;
		checkActorGeofenceProximity(t.pos, $dynamicActors);
	});

	// Sync V2X zones to bridge for 3D outline rendering (redraw every 5s)
	let zoneSyncInterval: ReturnType<typeof setInterval> | null = null;
	function getSyncedZones() {
		return $v2xZones.filter(shouldSyncZone).map(z => ({
			polygon: z.polygon,
			zone_kind: z.zone_kind,
			signal_type: z.signal_type,
			color: z.color,
		}));
	}

	$effect(() => {
		const zones = getSyncedZones();
		if ($sessionState === 'driving' && zones.length > 0) {
			syncV2xZones(zones);
			if (!zoneSyncInterval) {
				zoneSyncInterval = setInterval(() => {
					const latestZones = getSyncedZones();
					if (latestZones.length > 0) syncV2xZones(latestZones);
				}, 5000);
			}
		} else {
			if (zoneSyncInterval) {
				clearInterval(zoneSyncInterval);
				zoneSyncInterval = null;
			}
		}
	});

	function handleEndSession() {
		stopControlLoop();
		resetZoneProximity();
		resetActorGeofenceProximity();
		endSession();
	}

	function handleCameraSwitch(view: CameraView) {
		activeCamera = view;
		switchCamera(view);
	}

	/** End this drive and open the editor with its camera just behind the car. */
	function switchToEditor() {
		const t = currentTelemetry;
		const yaw = t.rot[1];
		const rad = (yaw * Math.PI) / 180;
		const pose = {
			x: t.pos[0] - Math.cos(rad) * 10,
			y: t.pos[1] - Math.sin(rad) * 10,
			z: t.pos[2] + 5,
			yaw,
			pitch: -15
		};
		handleEndSession();
		const query = new URLSearchParams(Object.entries(pose).map(([k, v]) => [k, v.toFixed(2)])).toString();
		setTimeout(() => goto(`/editor?${query}`), 150);
	}

	// ── control bar (pygame HUD mode) ──
	const RAIL_ICONS = {
		weather: 'M6.5 19a4.5 4.5 0 0 1-.4-8.98A6 6 0 0 1 17.7 8.1 4 4 0 0 1 18 19H6.5z',
		traffic: 'M3 13l1.5-5h15L21 13v6h-2v-2H5v2H3v-6zm2.2 0h13.6l-1-3.5H6.2L5.2 13zM7 17a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
		camera: 'M4 7h3l2-2h6l2 2h3v12H4V7zm8 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
		trajectory: 'M4 18c6 0 4-12 10-12 4 0 4 6 6 6M4 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
		teleport: 'M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10zm0-7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
		packets: 'M4 6h16M4 12h16M4 18h10',
		v2x: 'M12 12a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm-4.2 3.2a6 6 0 0 1 0-8.4M16.2 6.8a6 6 0 0 1 0 8.4M5 18a10 10 0 0 1 0-14M19 4a10 10 0 0 1 0 14',
		fleet: 'M4 6h16v12H4zM12 8v8M8 12h8',
		scenarios: 'M8 5v14l11-7L8 5z',
		map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zm6-2v14m6-12v14',
		clear: 'M5 7h14M9 7V4h6v3m-7 4v6m4-6v6M6 7l1 13h10l1-13',
		respawn: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
		end: 'M12 3v9m6.4-6.4a9 9 0 1 1-12.8 0',
		calibrate: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0-5v3m0 12v3M3 12h3m12 0h3',
		editor: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'
	};
	type PanelName = 'weather' | 'traffic' | 'camera' | 'trajectory' | 'teleport' | 'fleet';
	function togglePanel(name: PanelName) {
		const open = {
			weather: showWeatherPanel,
			traffic: showTrafficPanel,
			camera: showCameraPanel,
			trajectory: showTrajectoryPanel,
			teleport: showTeleportPanel,
			fleet: showFleetPanel
		}[name];
		showWeatherPanel = name === 'weather' && !open;
		showTrafficPanel = name === 'traffic' && !open;
		showCameraPanel = name === 'camera' && !open;
		showTrajectoryPanel = name === 'trajectory' && !open;
		showTeleportPanel = name === 'teleport' && !open;
		showFleetPanel = name === 'fleet' && !open;
	}
	let panelItems: RailItem[] = $derived([
		{ id: 'weather', label: 'Weather', icon: RAIL_ICONS.weather, active: showWeatherPanel, onClick: () => togglePanel('weather') },
		{ id: 'traffic', label: 'Traffic', icon: RAIL_ICONS.traffic, active: showTrafficPanel, onClick: () => togglePanel('traffic') },
		{ id: 'camera', label: 'Camera settings', icon: RAIL_ICONS.camera, active: showCameraPanel, onClick: () => togglePanel('camera') },
		{ id: 'trajectory', label: 'Trajectory', icon: RAIL_ICONS.trajectory, active: showTrajectoryPanel, onClick: () => togglePanel('trajectory') },
		{ id: 'teleport', label: 'Teleport', title: "Teleport this session's ego to a coordinate", icon: RAIL_ICONS.teleport, active: showTeleportPanel, onClick: () => togglePanel('teleport') },
		{ id: 'packets', label: 'Packets', title: 'Live WebSocket wire log', icon: RAIL_ICONS.packets, active: showPacketPanel, onClick: () => { showPacketPanel = !showPacketPanel; } },
		{ id: 'fleet', label: 'Fleet', title: 'V2X fleet: emergency vehicles and civilians that react to V2X messages', icon: RAIL_ICONS.fleet, active: showFleetPanel, onClick: () => togglePanel('fleet') },
		{ id: 'scenarios', label: 'Scenarios', title: 'OpenSCENARIO (X)', icon: RAIL_ICONS.scenarios, active: showXoscPicker, onClick: () => { showXoscPicker = !showXoscPicker; showTeleportPanel = false; } },
		{ id: 'map', label: mapMode === 'overlay' ? 'Map: floating' : 'Map: full panel', title: 'Toggle map: full panel / floating overlay', icon: RAIL_ICONS.map, active: mapMode === 'panel', onClick: toggleMapMode }
	]);
	let cameraItems: RailItem[] = $derived(
		(['chase', 'hood', 'bird', 'free'] as CameraView[]).map((view) => ({
			id: `view-${view}`,
			label: `${view[0].toUpperCase()}${view.slice(1)}`,
			title: `${view[0].toUpperCase()}${view.slice(1)} camera (Tab cycles the views)`,
			active: activeCamera === view,
			onClick: () => handleCameraSwitch(view)
		}))
	);
	let sessionItems: RailItem[] = $derived([
		...(inputMode === 'wheel' && gamepad
			? [{ id: 'calibrate', label: 'Calibrate wheel', icon: RAIL_ICONS.calibrate, onClick: () => { showCalibration = true; } } as RailItem]
			: []),
		{ id: 'clear', label: 'Clear NPCs', title: 'Delete all non-ego vehicles (traffic, scenario actors, trajectory playback, placed cars)', icon: RAIL_ICONS.clear, tone: 'warn', onClick: () => clearNonEgoVehicles() },
		{ id: 'respawn', label: 'Respawn', icon: RAIL_ICONS.respawn, onClick: () => respawnVehicle() },
		{ id: 'editor', label: 'Switch to editor', title: 'End this drive and open the editor camera just behind the car', icon: RAIL_ICONS.editor, onClick: switchToEditor },
		{ id: 'end', label: 'End session', icon: RAIL_ICONS.end, tone: 'danger', onClick: handleEndSession }
	]);
	let controlSections: ControlSection[] = $derived([
		{ title: 'Panels', items: panelItems },
		{
			title: 'Camera',
			items: cameraItems,
			note: activeCamera === 'bird' && $birdAltitude !== null ? `altitude ${Math.round($birdAltitude)} m` : undefined
		},
		{ title: 'Session', items: sessionItems }
	]);

	function handleCalibrationComplete() {
		showCalibration = false;
	}

	function setInputMode(mode: InputMode) {
		inputMode = mode;
	}

	// Control send policy: event-driven + heartbeat.
	// The server's physics ticks at 20 Hz and only reads the LATEST input per
	// tick, so sending faster than that is pure overhead (the old
	// requestAnimationFrame loop re-sent every display frame — 60-240 pkt/s).
	// Instead: send immediately when the input changes (no added latency),
	// plus a 20 Hz heartbeat so the server always has a fresh value.
	const CONTROL_HEARTBEAT_MS = 50; // matches the server's 20 Hz tick

	function currentInput() {
		return inputMode === 'wheel' ? $normalizedInput : $keyboardInput;
	}

	function startControlLoop() {
		if (controlLoopId !== null) return;
		controlLoopId = window.setInterval(() => {
			const input = currentInput();
			sendControl(input.steer, input.throttle, input.brake, input.reverse);
		}, CONTROL_HEARTBEAT_MS);
	}

	function stopControlLoop() {
		if (controlLoopId !== null) {
			clearInterval(controlLoopId);
			controlLoopId = null;
		}
	}

	// Immediate send on input change (keydown/keyup, wheel movement) so
	// steering never waits for the next heartbeat. The keyboard store updates
	// every animation frame (smooth steer ramping) even when values are
	// unchanged, so dedupe identical values and enforce a minimum gap —
	// otherwise this effect would re-create the per-frame flood.
	const CONTROL_MIN_GAP_MS = 25;
	let lastCtrlSent = { steer: NaN, throttle: NaN, brake: NaN, reverse: false, at: 0 };
	$effect(() => {
		const input = inputMode === 'wheel' ? $normalizedInput : $keyboardInput;
		if (controlLoopId === null) return; // only while driving
		const now = performance.now();
		const changed =
			input.steer !== lastCtrlSent.steer ||
			input.throttle !== lastCtrlSent.throttle ||
			input.brake !== lastCtrlSent.brake ||
			input.reverse !== lastCtrlSent.reverse;
		if (!changed || now - lastCtrlSent.at < CONTROL_MIN_GAP_MS) return;
		lastCtrlSent = { steer: input.steer, throttle: input.throttle, brake: input.brake, reverse: input.reverse, at: now };
		sendControl(input.steer, input.throttle, input.brake, input.reverse);
	});

	function handleKeydown(e: KeyboardEvent) {
		if (isTypingTarget(e.target)) return;
		if (showKeyHints && driveState === 'driving' && DRIVING_KEYS.has(e.key)) showKeyHints = false;
		if (e.key === 'Tab' && driveState === 'driving') {
			e.preventDefault(); // cycle the camera: chase -> hood -> bird -> free
			const order: CameraView[] = ['chase', 'hood', 'bird', 'free'];
			handleCameraSwitch(order[(order.indexOf(activeCamera) + 1) % order.length]);
			return;
		}
		if ((e.key === 'h' || e.key === 'H') && driveState === 'driving' && hudMode === 'pygame') {
			hudVisible = !hudVisible;
			return;
		}
		if (e.key === 'Escape') {
			if (showObjectPlacer) {
				showObjectPlacer = false;
			} else if (showV2xPlacer) {
				showV2xPlacer = false;
			} else if (driveState === 'driving' || driveState === 'ready') {
				handleEndSession();
			}
		}
		if (driveState !== 'driving') return;
		if (e.key === 'r') {
			respawnVehicle();
		}
		if (e.key === 'p' || e.key === 'P') {
			showObjectPlacer = !showObjectPlacer;
			showV2xPlacer = false;
			if (showObjectPlacer && objects.length === 0) {
				requestObjects();
			}
		}
		if (e.key === 'v' || e.key === 'V') {
			showV2xPlacer = !showV2xPlacer;
			showObjectPlacer = false;
		}
		if ((e.key === 'u' || e.key === 'U') && !showObjectPlacer && !showV2xPlacer) {
			undoPlace();
		}
		if (e.key === 'x' || e.key === 'X') {
			showXoscPicker = !showXoscPicker;
		}
	}
</script>

<svelte:head>
	<title>V2X Drive</title>
</svelte:head>

<svelte:window onkeydown={handleKeydown} onbeforeunload={cleanupSession} />

<div class="sr-theme h-screen w-screen bg-black relative overflow-hidden" style="--hud-w: {driveState === 'driving' ? hudWidth : '0px'}; --rail-w: {driveState === 'driving' ? railWidth : '0px'}">
	{#if showCalibration}
		<CalibrationWizard onComplete={handleCalibrationComplete} />
	{/if}

	{#if showXoscPicker}
		<ScenarioPicker onclose={() => { showXoscPicker = false; }} />
	{/if}

	<!-- The start screen draws its own Home link. Driving HUD: the top-left is the map toggle,
	     so the link sits in the top-center pill. -->
	{#if driveState !== 'idle' && driveState !== 'connecting'}
		<a
			href="/"
			class="absolute z-[70] top-3 left-1/2 -translate-x-1/2 rounded-full border border-gray-700/70 bg-gray-900/90 px-4 py-1.5 text-[11px] font-semibold tracking-[0.16em] text-gray-300 uppercase backdrop-blur transition hover:text-white"
		>
			&larr; Home
		</a>
	{/if}
	{#if $egoVoicesRole && driveState !== 'idle' && driveState !== 'connecting'}
		<div
			class="absolute z-[70] top-3 left-1/2 translate-x-16 rounded-full border border-rose-700/60 bg-gray-900/90 px-3 py-1.5 text-[11px] font-semibold tracking-[0.16em] text-rose-200 uppercase"
			title="This car publishes to the VOICES network under this scenario name"
			data-testid="voices-badge"
		>
			VOICES · {$egoVoicesRole}
		</div>
	{/if}

	{#if driveState === 'idle' || driveState === 'connecting'}
		<DriveLobby
			{connected}
			{maps}
			{selectedMap}
			mapBusy={$mapSwitching || !canSwitchMap}
			onMapSwitch={handleMapSwitch}
			{vehicles}
			{selectedVehicle}
			onSelectVehicle={(id) => { selectedVehicle = id; }}
			{inputMode}
			{gamepad}
			onInputMode={setInputMode}
			onCalibrate={() => { showCalibration = true; }}
			voicesAvailable={$voicesSlotsInfo.available}
			voicesSlots={$voicesSlots}
			{voicesEnabled}
			{voicesSlot}
			{voicesHint}
			{voicesBlocked}
			slotLabel={voicesSlotLabel}
			onVoicesEnabled={(on) => { voicesEnabled = on; }}
			onVoicesSlot={(name) => { voicesSlot = name; }}
			{scenarios}
			{selectedScenario}
			onSelectScenario={(file) => { selectedScenario = file; }}
			onDeleteScenario={handleDeleteScenario}
			{numZones}
			onClearZones={handleNewScenario}
			onPlanZones={() => { showZoneEditor = true; }}
			onOpenXosc={() => { showXoscPicker = true; }}
			{pendingSpawn}
			onForgetSpawn={() => { pendingSpawn = null; }}
			onStart={handleQuickStart}
		/>

	{:else if driveState === 'reconstructing'}
		<LoadingScreen label="Scene" />

	{:else if driveState === 'driving'}
		<!-- Tesla-style split layout: camera left, map right -->
		<div class="flex h-full w-full">
			<!-- Left: Camera feed + HUD -->
			<div class="relative flex-1 min-w-0">
				<CameraViewComponent
					bind:this={cameraViewRef}
					activeView={activeCamera}
					onSwitchView={handleCameraSwitch}
					onZoom={zoomCamera}
					onZoomReset={resetCameraZoom}
				/>
				<!-- names above the actors in the picture -->
				<ActorLabels actors={currentTelemetry.nearby_actors ?? []} camera={currentTelemetry.camera ?? null} />
				{#if inputMode === 'keyboard'}<KeyHints visible={showKeyHints} />{/if}
				<!-- Classic on-camera HUD (throttle/brake bars, speed, steering dot) —
				     reverted to the pre-dashboard-overhaul look by user request. -->
				{#if hudMode === 'classic'}
					<HudOverlay telemetry={currentTelemetry} isRecording={true} />
					<!-- the V2X perspective keeps its place on the left in the classic layout too -->
					<div class="absolute bottom-4 left-4 z-20 max-h-[45vh] w-[300px] overflow-y-auto rounded-xl border border-white/10 bg-black/40 p-2 backdrop-blur-md">
						<V2xPerspectivePanel />
					</div>
				{:else if hudVisible}
					<DrivingHud telemetry={currentTelemetry} clientFps={$clientFps} {inputMode} {connected}>
						<ControlBar sections={controlSections} />
					</DrivingHud>
				{/if}

				{#if hudMode === 'classic'}
				<!-- Camera switcher (top-right) -->
				<div class="absolute top-4 right-4 z-20 flex items-center gap-0.5 bg-black/40 backdrop-blur-md rounded-xl border border-white/10 p-1 shadow-lg pointer-events-auto">
					{#each [{ id: 'chase', label: 'Chase' }, { id: 'hood', label: 'Hood' }, { id: 'bird', label: 'Bird' }, { id: 'free', label: 'Free' }] as view}
						<button onclick={() => handleCameraSwitch(view.id as CameraView)}
							aria-pressed={activeCamera === view.id}
							class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {activeCamera === view.id
								? 'bg-white/15 text-white shadow-sm'
								: 'text-gray-400 hover:text-white hover:bg-white/5'}">
							{view.label}
						</button>
					{/each}
				</div>

				<!-- Bird's-eye altitude readout (below the camera switcher) -->
				{#if activeCamera === 'bird' && $birdAltitude !== null}
					<div class="absolute top-16 right-4 z-20 flex items-center gap-1.5 bg-black/40 backdrop-blur-md rounded-lg border border-white/10 px-2.5 py-1 shadow-lg pointer-events-none">
						<span class="text-[10px] font-medium text-gray-400 tracking-wide">ALT</span>
						<span class="text-xs font-mono text-gray-200">{Math.round($birdAltitude)}m</span>
					</div>
				{/if}

				<!-- Status badges (top-left) — hidden in overlay-map mode to avoid collision with the floating mini-map -->
				<div class="absolute top-4 left-4 z-20 flex items-center gap-2 bg-black/40 backdrop-blur-md rounded-xl border border-white/10 px-3 py-1.5 shadow-lg pointer-events-auto {mapMode === 'overlay' ? 'hidden' : ''}">
					<span class="w-2 h-2 rounded-full {connected ? 'bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.7)]' : 'bg-red-500'}"></span>
					<span class="text-xs font-medium text-gray-200 tracking-wide">
						{inputMode === 'keyboard' ? 'WASD' : 'Wheel'}
					</span>
					{#if inputMode === 'wheel' && gamepad}
						<span class="h-3.5 w-px bg-white/15"></span>
						<button onclick={() => showCalibration = true}
							class="text-xs text-gray-400 hover:text-white transition-colors cursor-pointer">
							Cal
						</button>
					{/if}
				</div>

				<!-- Bottom action bar -->
				<div class="absolute bottom-4 left-4 z-20 flex flex-col items-stretch gap-0.5 bg-black/40 backdrop-blur-md rounded-xl border border-white/10 p-1 shadow-lg pointer-events-auto">
					<!-- Panel toggles -->
					<button onclick={() => { showWeatherPanel = !showWeatherPanel; showTrafficPanel = false; showCameraPanel = false; showTrajectoryPanel = false; showTeleportPanel = false; showFleetPanel = false; }}
						aria-pressed={showWeatherPanel}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showWeatherPanel
							? 'bg-cyan-600 text-white shadow-[0_0_8px_rgba(8,145,178,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}">
						Weather
					</button>
					<button onclick={() => { showTrafficPanel = !showTrafficPanel; showWeatherPanel = false; showCameraPanel = false; showTrajectoryPanel = false; showTeleportPanel = false; showFleetPanel = false; }}
						aria-pressed={showTrafficPanel}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showTrafficPanel
							? 'bg-amber-600 text-white shadow-[0_0_8px_rgba(217,119,6,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}">
						Traffic
					</button>
					<button onclick={() => { showCameraPanel = !showCameraPanel; showWeatherPanel = false; showTrafficPanel = false; showTrajectoryPanel = false; showTeleportPanel = false; showFleetPanel = false; }}
						aria-pressed={showCameraPanel}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showCameraPanel
							? 'bg-cyan-600 text-white shadow-[0_0_8px_rgba(8,145,178,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}">
						Camera
					</button>
					<button onclick={() => { showTrajectoryPanel = !showTrajectoryPanel; showWeatherPanel = false; showTrafficPanel = false; showCameraPanel = false; showTeleportPanel = false; showFleetPanel = false; }}
						aria-pressed={showTrajectoryPanel}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showTrajectoryPanel
							? 'bg-blue-600 text-white shadow-[0_0_8px_rgba(37,99,235,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}">
						Trajectory
					</button>
					<button onclick={() => { showTeleportPanel = !showTeleportPanel; showWeatherPanel = false; showTrafficPanel = false; showCameraPanel = false; showTrajectoryPanel = false; showFleetPanel = false; }}
						aria-pressed={showTeleportPanel}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showTeleportPanel
							? 'bg-emerald-600 text-white shadow-[0_0_8px_rgba(5,150,105,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}"
						title="Teleport this session's ego to a coordinate">
						Teleport
					</button>
					<button onclick={() => { showPacketPanel = !showPacketPanel; }}
						aria-pressed={showPacketPanel}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showPacketPanel
							? 'bg-blue-600 text-white shadow-[0_0_8px_rgba(37,99,235,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}"
						title="Live WebSocket wire log — every packet, verbatim">
						Packets
					</button>
					<button onclick={() => { showFleetPanel = !showFleetPanel; showWeatherPanel = false; showTrafficPanel = false; showCameraPanel = false; showTrajectoryPanel = false; showTeleportPanel = false; }}
						aria-pressed={showFleetPanel}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showFleetPanel
							? 'bg-rose-600 text-white shadow-[0_0_8px_rgba(225,29,72,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}"
						title="V2X fleet — emergency vehicles and civilians that react to V2X messages">
						Fleet
					</button>
					<button onclick={() => { showXoscPicker = !showXoscPicker; showTeleportPanel = false; }}
						aria-pressed={showXoscPicker}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer {showXoscPicker
							? 'bg-purple-600 text-white shadow-[0_0_8px_rgba(147,51,234,0.45)]'
							: 'text-gray-300 hover:text-white hover:bg-white/5'}"
						title="OpenSCENARIO (X)">
						Scenarios
					</button>
					<button onclick={toggleMapMode}
						aria-pressed={mapMode === 'overlay'}
						aria-label={mapMode === 'overlay' ? 'Switch map to full panel' : 'Switch map to floating overlay'}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide transition-all duration-200 cursor-pointer text-gray-300 hover:text-white hover:bg-white/5"
						title="Toggle map: full panel / floating overlay">
						Map
					</button>

					<span class="h-px w-full bg-white/15 my-1.5"></span>

					<button onclick={() => clearNonEgoVehicles()}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide bg-orange-600/80 hover:bg-orange-600 text-white transition-all duration-200 cursor-pointer"
						title="Delete all non-ego vehicles (traffic, scenario actors, trajectory playback, placed cars)">
						Clear NPCs
					</button>
					<button onclick={() => respawnVehicle()}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide bg-blue-600/80 hover:bg-blue-600 text-white transition-all duration-200 cursor-pointer">
						Respawn
					</button>
					<button onclick={handleEndSession}
						class="px-3 py-1.5 rounded-lg text-xs font-medium tracking-wide bg-red-600/80 hover:bg-red-600 text-white transition-all duration-200 cursor-pointer">
						End
					</button>
				</div>

				{:else if hudVisible}
					<!-- right column: the V2X perspective, in the same style as the HUD column -->
					<aside
						class="absolute inset-y-0 right-0 z-20 flex w-[300px] max-w-[46vw] flex-col overflow-y-auto bg-black/40 px-3 py-2 font-mono text-[12px] leading-[18px] text-gray-100 backdrop-blur-[2px] pointer-events-auto"
						data-testid="v2x-sidebar"
						aria-label="V2X"
					>
						<V2xPerspectivePanel />
						<!-- the driver's messages, built from the BSMs the ego hears -->
						<V2xMessagesPanel />
						<div class="mt-auto pt-3 text-[10px] text-gray-500">Tab: next camera · H: hide the sidebars</div>
					</aside>
				{/if}

				<!-- Overlays and panels live between the HUD column (--hud-w) and the V2X column (--rail-w) -->
				<div class="absolute inset-y-0 pointer-events-none [&>*]:pointer-events-auto" style="left: var(--hud-w, 0px); right: var(--rail-w, 0px)">
				{#if mapMode === 'overlay' && mapData}
					<DriveMiniMap
						roadLines={mapData.road_network}
						originLat={mapData.geo_ref.origin_lat}
						originLon={mapData.geo_ref.origin_lon}
						fullPanel={false}
						corner={hudMode === 'pygame' ? 'bottom-right' : 'top-left'}
					/>
				{/if}

				<!-- V2X toast notifications -->
				<V2xToast />

				<!-- V2X Signal Placer Panel -->
				{#if showV2xPlacer}
					<V2xSignalPlacer onClose={() => { showV2xPlacer = false; }} />
				{/if}

				<!-- Weather Settings Panel -->
				{#if showWeatherPanel}
					<WeatherPanel onClose={() => { showWeatherPanel = false; }} />
				{/if}

				<!-- Traffic Panel -->
				{#if showTrafficPanel}
					<TrafficPanel onClose={() => { showTrafficPanel = false; }} />
				{/if}

				<!-- Camera Settings Panel -->
				{#if showCameraPanel}
					<CameraSettingsPanel onClose={() => { showCameraPanel = false; }} />
				{/if}

				<!-- Trajectory Panel -->
				{#if showTrajectoryPanel}
					<TrajectoryPanel onClose={() => { showTrajectoryPanel = false; }} />
				{/if}

				<!-- V2X Fleet Panel -->
				{#if showFleetPanel}
					<V2xVehiclePanel onClose={() => { showFleetPanel = false; }} />
				{/if}

				<!-- Teleport Panel -->
				{#if showTeleportPanel}
					<TeleportPanel
						onClose={() => { showTeleportPanel = false; }}
						roadLines={mapData?.road_network ?? []}
						originLat={mapData?.geo_ref?.origin_lat ?? null}
						originLon={mapData?.geo_ref?.origin_lon ?? null}
					/>
				{/if}

				</div>
			</div>

			<!-- Draggable divider -->
			{#if mapData && mapMode === 'panel'}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="relative w-1 flex-shrink-0 bg-gray-800 hover:bg-cyan-500/60 {dragging ? 'bg-cyan-500' : ''} cursor-col-resize transition-colors group"
					onpointerdown={handleDividerDown}
					title="Drag to resize"
				>
					<!-- Wider invisible hit area for easier grabbing -->
					<div class="absolute inset-y-0 -left-1.5 -right-1.5"></div>
					<!-- Visible grip dots -->
					<div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col gap-1 opacity-40 group-hover:opacity-100 transition-opacity pointer-events-none">
						<span class="block w-0.5 h-0.5 rounded-full bg-white"></span>
						<span class="block w-0.5 h-0.5 rounded-full bg-white"></span>
						<span class="block w-0.5 h-0.5 rounded-full bg-white"></span>
						<span class="block w-0.5 h-0.5 rounded-full bg-white"></span>
					</div>
				</div>

				<!-- Right: Full map panel -->
				<div class="flex-shrink-0 bg-gray-950" style="width: {mapPanelWidth}px;">
					<DriveMiniMap
						roadLines={mapData.road_network}
						originLat={mapData.geo_ref.origin_lat}
						originLon={mapData.geo_ref.origin_lon}
						fullPanel={true}
					/>
				</div>
			{/if}

			<!-- Right: docked packet console (devtools-style side panel) -->
			{#if showPacketPanel}
				<div class="flex-shrink-0 h-full w-[420px] max-w-[40vw]">
					<PacketLogPanel onClose={() => { showPacketPanel = false; }} />
				</div>
			{/if}
		</div>

		<!-- Object Placer Panel — slide-in from bottom-left -->
		{#if showObjectPlacer}
			<div class="absolute bottom-16 left-2 z-30 w-72 max-h-[30rem] bg-gray-900/95 border border-gray-700 rounded-xl overflow-hidden pointer-events-auto flex flex-col" style="left: calc(var(--hud-w, 0px) + 0.5rem)">
				<div class="p-2 border-b border-gray-700 space-y-2">
					<div class="flex items-center gap-2">
						<input
							type="text"
							bind:value={objectFilter}
							placeholder="Search objects..."
							class="flex-1 px-2 py-1 bg-gray-800 border border-gray-600 rounded text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
						/>
						<button onclick={() => undoPlace()}
							class="px-2 py-1 bg-yellow-600/70 hover:bg-yellow-600 rounded text-xs text-white"
							title="Undo last (U)">
							Undo
						</button>
						<button onclick={() => { showObjectPlacer = false; }}
							class="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-gray-300">
							X
						</button>
					</div>

					<div class="grid grid-cols-2 gap-1 rounded bg-gray-800/70 p-1">
						<button
							onclick={() => { actorSpawnMode = 'static'; }}
							class="px-2 py-1 rounded text-[10px] font-medium transition-colors {actorSpawnMode === 'static'
								? 'bg-blue-600 text-white'
								: 'text-gray-400 hover:text-white'}"
						>
							Static
						</button>
						<button
							onclick={() => { actorSpawnMode = 'autopilot'; }}
							class="px-2 py-1 rounded text-[10px] font-medium transition-colors {actorSpawnMode === 'autopilot'
								? 'bg-red-600 text-white'
								: 'text-gray-400 hover:text-white'}"
						>
							Autopilot
						</button>
					</div>

					{#if actorSpawnMode === 'autopilot'}
						<div class="grid grid-cols-[4.5rem_1fr] gap-1.5">
							<input
								type="number"
								min="5"
								max="250"
								step="5"
								bind:value={geofenceRadiusM}
								onblur={() => { geofenceRadiusM = clampGeofenceRadius(geofenceRadiusM); }}
								class="px-2 py-1 bg-gray-800 border border-gray-600 rounded text-xs text-white focus:outline-none focus:border-red-500"
								title="Geofence radius in meters"
							/>
							<input
								type="text"
								bind:value={dynamicActorMessage}
								placeholder="Geofence message..."
								class="px-2 py-1 bg-gray-800 border border-gray-600 rounded text-xs text-white placeholder-gray-500 focus:outline-none focus:border-red-500"
							/>
						</div>
					{/if}
				</div>
				<div class="overflow-y-auto flex-1">
					{#each filteredObjects as obj}
						<button
							onclick={() => spawnFromActorPanel(obj)}
							disabled={actorSpawnMode === 'autopilot' && obj.category !== 'vehicle'}
							class="w-full px-3 py-1.5 text-left text-xs transition-colors flex items-center gap-2 {actorSpawnMode === 'autopilot' && obj.category !== 'vehicle'
								? 'opacity-40 cursor-not-allowed'
								: 'hover:bg-gray-800 cursor-pointer'}"
						>
							<span class="w-1.5 h-1.5 rounded-full {obj.category === 'vehicle' ? 'bg-blue-400' : 'bg-orange-400'}"></span>
							<span class="text-white truncate">{obj.name}</span>
							<span class="text-gray-500 text-[10px] ml-auto">{obj.category}</span>
						</button>
					{/each}
					{#if filteredObjects.length === 0}
						<p class="p-3 text-xs text-gray-500 text-center">
							{objects.length === 0 ? 'Loading...' : 'No matches'}
						</p>
					{/if}
					{#if activeDynamicActors.length > 0}
						<div class="border-t border-gray-700 p-2">
							<p class="mb-1 text-[10px] uppercase tracking-wide text-gray-500">Moving actors</p>
							<div class="space-y-1">
								{#each activeDynamicActors as actor (actor.actor_id)}
									<div class="flex items-center gap-2 rounded bg-gray-800/60 px-2 py-1">
										<div class="min-w-0 flex-1">
											<p class="truncate text-xs text-white">{actor.name || actor.blueprint}</p>
											<p class="text-[10px] text-gray-500">{actor.geofence_radius}m radius</p>
										</div>
										<button
											onclick={() => despawnDynamicActor(actor.actor_id)}
											class="px-2 py-0.5 rounded bg-red-600/60 hover:bg-red-600 text-[10px] text-white transition-colors"
										>
											Remove
										</button>
									</div>
								{/each}
							</div>
						</div>
					{/if}
				</div>
				<div class="p-1.5 border-t border-gray-700">
					{#if showSaveDialog}
						<div class="flex gap-1">
							<input
								type="text"
								bind:value={scenarioName}
								placeholder="Scenario name..."
								class="flex-1 px-2 py-1 bg-gray-800 border border-gray-600 rounded text-xs text-white placeholder-gray-500 focus:outline-none"
								onkeydown={(e) => { if (e.key === 'Enter') handleSaveScenario(); if (e.key === 'Escape') showSaveDialog = false; }}
							/>
							<button onclick={handleSaveScenario}
								class="px-2 py-1 bg-green-600/70 hover:bg-green-600 rounded text-xs text-white">
								Save
							</button>
						</div>
					{:else}
						<div class="flex items-center justify-between">
							<span class="text-[10px] text-gray-500">
								{numPlaced} obj{#if numZones > 0}, {numZones} zone{numZones !== 1 ? 's' : ''}{/if} · P toggle
							</span>
							{#if numPlaced > 0 || numZones > 0}
								<button onclick={() => { showSaveDialog = true; }}
									class="px-2 py-0.5 bg-green-600/50 hover:bg-green-600 rounded text-[10px] text-white">
									Save Scene
								</button>
							{/if}
						</div>
					{/if}
				</div>
			</div>
		{/if}

	{:else if driveState === 'error'}
		<div class="absolute inset-0 flex items-center justify-center bg-gray-950">
			<div class="text-center max-w-md px-8">
				<div class="w-12 h-12 mx-auto mb-4 rounded-full border-2 border-accent/50 flex items-center justify-center">
					<svg class="w-6 h-6 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
						<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
					</svg>
				</div>
				<p class="font-display text-lg text-white font-bold tracking-widest uppercase mb-2">Error</p>
				<p class="text-sm font-body text-gray-400 mb-6">{error}</p>
				<button onclick={() => sessionState.set('idle')}
					class="px-8 py-2.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl text-sm font-body tracking-wider text-white transition-all duration-200 cursor-pointer">
					TRY AGAIN
				</button>
			</div>
		</div>
	{/if}

	<!-- V2X message viewer: floating vehicle list + per-vehicle message windows (any session state) -->

	{#if showZoneEditor}
		<V2xZoneEditor onclose={() => { showZoneEditor = false; }} />
	{/if}
</div>
