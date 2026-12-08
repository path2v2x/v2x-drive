<!--
	The drive page's start screen: the twin behind everything, a drive / editor switch, one start
	button, a chip for every current choice, and a see-through bar along the bottom whose tabs open
	the settings panels. The page owns all the state; this component shows it and reports clicks.
-->
<script lang="ts">
	import { DRIVE_KEYS } from '$lib/driveKeys';
	import type { DriveMapId, DriveMapOption, ScenarioInfo, VoicesSlot } from '$lib/types';

	type InputMode = 'keyboard' | 'wheel';
	type Tab = 'input' | 'world' | 'vehicle' | 'voices' | 'scenario' | 'keys';
	interface VehicleChoice {
		id: string;
		name: string;
		wheels?: number;
	}

	interface Props {
		connected: boolean;
		maps: DriveMapOption[];
		selectedMap: DriveMapId;
		mapBusy: boolean;
		onMapSwitch: (id: DriveMapId) => void;
		vehicles: VehicleChoice[];
		selectedVehicle: string;
		onSelectVehicle: (id: string) => void;
		inputMode: InputMode;
		gamepad: boolean;
		onInputMode: (mode: InputMode) => void;
		onCalibrate: () => void;
		voicesAvailable: boolean;
		voicesSlots: VoicesSlot[];
		voicesEnabled: boolean;
		voicesSlot: string;
		voicesHint: string;
		voicesBlocked: boolean;
		slotLabel: (slot: VoicesSlot) => string;
		onVoicesEnabled: (on: boolean) => void;
		onVoicesSlot: (name: string) => void;
		scenarios: ScenarioInfo[];
		selectedScenario: string;
		onSelectScenario: (file: string) => void;
		onDeleteScenario: (file: string) => void;
		numZones: number;
		onClearZones: () => void;
		onPlanZones: () => void;
		onOpenXosc: () => void;
		pendingSpawn: { x: number; y: number } | null;
		onForgetSpawn: () => void;
		onStart: () => void;
		editorHref?: string;
	}

	let {
		connected, maps, selectedMap, mapBusy, onMapSwitch,
		vehicles, selectedVehicle, onSelectVehicle,
		inputMode, gamepad, onInputMode, onCalibrate,
		voicesAvailable, voicesSlots, voicesEnabled, voicesSlot, voicesHint, voicesBlocked, slotLabel, onVoicesEnabled, onVoicesSlot,
		scenarios, selectedScenario, onSelectScenario, onDeleteScenario, numZones, onClearZones,
		onPlanZones, onOpenXosc, pendingSpawn, onForgetSpawn, onStart, editorHref = '/editor'
	}: Props = $props();

	let tab = $state<Tab | null>(null);
	let mode = $state<'drive' | 'editor'>('drive');
	let editor = $derived(mode === 'editor');

	let tabs = $derived<[Tab, string][]>(
		editor
			? [['world', 'World'], ['scenario', 'Scenario']]
			: [['input', 'Input'], ['world', 'World'], ['vehicle', 'Vehicle'], ['voices', 'Voices'], ['scenario', 'Scenario'], ['keys', 'Keys']]
	);

	let mapLabel = $derived(maps.find((m) => m.id === selectedMap)?.label ?? selectedMap);
	let place = $derived(selectedMap === 'richmond' ? 'Richmond Field Station' : mapLabel);

	let vehicleIndex = $derived(vehicles.findIndex((v) => v.id === selectedVehicle));
	let vehicle = $derived(vehicleIndex >= 0 ? vehicles[vehicleIndex] : null);
	function vehicleName(v: VehicleChoice | null): string {
		return v ? v.name + (v.wheels === 2 ? ' (bike)' : '') : 'Loading vehicles';
	}
	function stepVehicle(d: number) {
		const n = vehicles.length;
		if (!n) return;
		onSelectVehicle(vehicles[(Math.max(0, vehicleIndex) + d + n) % n].id);
	}

	let slot = $derived(voicesSlots.find((s) => s.name === voicesSlot) ?? null);
	const selectable = (s: VoicesSlot) => s.state === 'free' || s.state === 'kept';
	/** The next slot that can be taken, as the old dropdown offered only those. */
	function stepSlot(d: number) {
		const n = voicesSlots.length;
		if (!n) return;
		const i = voicesSlots.findIndex((s) => s.name === voicesSlot);
		const start = i < 0 ? (d > 0 ? -1 : 0) : i;
		for (let k = 1; k <= n; k++) {
			const j = (((start + d * k) % n) + n) % n;
			if (selectable(voicesSlots[j])) {
				onVoicesSlot(voicesSlots[j].name);
				return;
			}
		}
	}

	let scenarioOptions = $derived([
		{ file: '', name: 'No scenario', sub: 'empty world' },
		...scenarios.map((s) => ({
			file: s.file,
			name: s.name,
			sub: `${s.object_count} obj` + (s.zone_count ? `, ${s.zone_count} zone${s.zone_count === 1 ? '' : 's'}` : '')
		}))
	]);
	let scenarioIndex = $derived(Math.max(0, scenarioOptions.findIndex((o) => o.file === selectedScenario)));
	function stepScenario(d: number) {
		const n = scenarioOptions.length;
		onSelectScenario(scenarioOptions[(scenarioIndex + d + n) % n].file);
	}

	let chips = $derived<{ tab: Tab; label: string; value: string }[]>(
		editor
			? [
					{ tab: 'world', label: 'Map', value: mapLabel },
					{ tab: 'scenario', label: 'Scenario', value: scenarioOptions[scenarioIndex].name }
				]
			: [
					{ tab: 'world', label: 'Map', value: mapLabel },
					{ tab: 'vehicle', label: 'Vehicle', value: vehicleName(vehicle) },
					{ tab: 'input', label: 'Input', value: inputMode },
					{ tab: 'voices', label: 'VOICES', value: !voicesAvailable ? 'Unavailable' : voicesEnabled ? voicesSlot || 'Pick a slot' : 'Local' },
					{ tab: 'scenario', label: 'Scenario', value: scenarioOptions[scenarioIndex].name }
				]
	);

	let inputHint = $derived(
		inputMode === 'keyboard'
			? 'W A S D to drive and Space to brake. Every key is in the Keys tab.'
			: gamepad
				? 'Wheel connected. Calibrate it once if the steering feels off.'
				: 'No wheel connected. Plug one in, or use the keyboard.'
	);

	function toggle(t: Tab) {
		tab = tab === t ? null : t;
	}
	function setMode(m: 'drive' | 'editor') {
		mode = m;
		if (m === 'editor' && tab !== null && tab !== 'world' && tab !== 'scenario') tab = null;
	}
</script>

<div class="lobby">
	<div class="backdrop" aria-hidden="true">
		<div class="bg bg1"></div>
		<div class="bg bg2"></div>
		<div class="bg bg3"></div>
		<div class="shade"></div>
		<div class="glow"></div>
	</div>

	<div class="layout">
		<header class="top">
			<div class="brand">
				<a href="/" class="home">&larr; Home</a>
				<div class="wordmark">
					<span class="name">V2X DRIVE</span>
					<span class="lbl">{place}</span>
				</div>
			</div>
			<span class="status"><span class="dot" class:dot-on={connected} aria-hidden="true"></span>{connected ? 'Connected' : 'Connecting'}</span>
		</header>

		<main class="center">
			<h1 class="title">v2x drive</h1>
			{#if !connected}
				<p class="tagline">Connecting to the drive server</p>
				<div class="progress" role="progressbar" aria-label="Connecting to the drive server"><div class="progress-bar"></div></div>
			{:else}
				<p class="tagline">{editor ? 'A free camera over the twin, with every actor listed' : 'Drive the digital twin in your browser'}</p>
				<div class="modes" role="group" aria-label="Mode">
					<button type="button" class="mode" class:mode-on={!editor} aria-pressed={!editor} onclick={() => setMode('drive')}>drive</button>
					<button type="button" class="mode" class:mode-on={editor} aria-pressed={editor} data-testid="mode-editor" onclick={() => setMode('editor')}>editor</button>
				</div>
				{#if editor}
					<a class="pill" href={editorHref}>open editor</a>
				{:else}
					<button type="button" class="pill" onclick={onStart}>start driving</button>
				{/if}
				<div class="chips">
					{#each chips as c (c.tab)}
						<button type="button" class="chip" class:chip-on={tab === c.tab} aria-pressed={tab === c.tab} onclick={() => toggle(c.tab)}>
							<span class="chip-label">{c.label}</span> {c.value}
						</button>
					{/each}
				</div>
				{#if pendingSpawn && !editor}
					<p class="note" data-testid="pending-spawn">
						Starts near the editor camera ({pendingSpawn.x.toFixed(0)}, {pendingSpawn.y.toFixed(0)}).
						<button type="button" class="link" onclick={onForgetSpawn}>forget</button>
					</p>
				{/if}
			{/if}
		</main>

		{#if connected}
			<div class="bottom">
				{#if tab}
					<section class="panel" aria-label="Settings">
						{#if tab === 'input'}
							<div class="field">
								<span class="lbl">Input</span>
								<div class="segs">
									<button type="button" class="seg" class:seg-on={inputMode === 'keyboard'} aria-pressed={inputMode === 'keyboard'} onclick={() => onInputMode('keyboard')}>Keyboard</button>
									<button type="button" class="seg" class:seg-on={inputMode === 'wheel'} class:seg-dim={!gamepad} aria-pressed={inputMode === 'wheel'} onclick={() => onInputMode('wheel')}>Wheel{gamepad ? '' : ' (not connected)'}</button>
								</div>
							</div>
							{#if inputMode === 'wheel' && gamepad}
								<button type="button" class="ghost" onclick={onCalibrate}>Calibrate</button>
							{/if}
							<p class="hint">{inputHint}</p>
						{:else if tab === 'world'}
							<div class="field">
								<span class="lbl">Map</span>
								<div class="segs">
									{#each maps as m (m.id)}
										<button type="button" class="seg" class:seg-on={m.id === selectedMap} aria-pressed={m.id === selectedMap} disabled={mapBusy} onclick={() => onMapSwitch(m.id)}>{m.label}</button>
									{/each}
								</div>
							</div>
							<p class="hint">{mapBusy ? 'The map is switching.' : 'Changing the map reloads the CARLA world for everyone on the server.'}</p>
						{:else if tab === 'vehicle'}
							<div class="field">
								<span class="lbl">Vehicle{vehicles.length ? ` · ${Math.max(0, vehicleIndex) + 1} of ${vehicles.length}` : ''}</span>
								<div class="stepper wide">
									<button type="button" class="arrow" aria-label="Previous vehicle" disabled={!vehicles.length} onclick={() => stepVehicle(-1)}>
										<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
									</button>
									<span class="val">{vehicleName(vehicle)}</span>
									<button type="button" class="arrow" aria-label="Next vehicle" disabled={!vehicles.length} onclick={() => stepVehicle(1)}>
										<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
									</button>
								</div>
							</div>
						{:else if tab === 'voices'}
							{#if voicesAvailable}
								<div class="field">
									<span class="lbl">VOICES</span>
									<div class="segs" data-testid="voices-toggle">
										<button type="button" class="seg" class:seg-on={!voicesEnabled} aria-pressed={!voicesEnabled} onclick={() => onVoicesEnabled(false)}>Local</button>
										<button type="button" class="seg" class:seg-on={voicesEnabled} aria-pressed={voicesEnabled} onclick={() => onVoicesEnabled(true)}>Publish</button>
									</div>
								</div>
								<div class="field" class:off={!voicesEnabled}>
									<span class="lbl">Slot{slot ? ` · ${slotLabel(slot)}` : ''}</span>
									<div class="stepper" data-testid="voices-slot">
										<button type="button" class="arrow" aria-label="Previous slot" disabled={!voicesEnabled} onclick={() => stepSlot(-1)}>
											<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
										</button>
										<span class="val">{slot ? slot.name : voicesSlot || 'No slot'}</span>
										<button type="button" class="arrow" aria-label="Next slot" disabled={!voicesEnabled} onclick={() => stepSlot(1)}>
											<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
										</button>
									</div>
								</div>
								<p class="hint" class:warn={voicesBlocked} data-testid="voices-hint">{voicesHint}</p>
							{:else}
								<p class="hint">No scenario slots: the DT scenario file is not available to this server.</p>
							{/if}
						{:else if tab === 'scenario'}
							<div class="field">
								<span class="lbl">Scenario · {scenarioOptions[scenarioIndex].sub}</span>
								<div class="stepper wide">
									<button type="button" class="arrow" aria-label="Previous scenario" onclick={() => stepScenario(-1)}>
										<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
									</button>
									<span class="val">{scenarioOptions[scenarioIndex].name}</span>
									<button type="button" class="arrow" aria-label="Next scenario" onclick={() => stepScenario(1)}>
										<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
									</button>
								</div>
							</div>
							{#if selectedScenario}
								<button type="button" class="ghost" onclick={() => onDeleteScenario(selectedScenario)}>Delete scenario</button>
							{:else if numZones > 0}
								<button type="button" class="ghost" onclick={onClearZones}>Clear zones</button>
							{/if}
						{:else if tab === 'keys'}
							<div class="keys">
								{#each DRIVE_KEYS as [k, what] (k)}
									<span class="keyrow"><kbd class="key">{k}</kbd><span class="lbl">{what}</span></span>
								{/each}
							</div>
						{/if}
					</section>
				{/if}
				<nav class="bar" aria-label="Menu sections">
					<div class="tabs">
						{#each tabs as [id, label] (id)}
							<button type="button" class="tab" class:tab-on={tab === id} aria-pressed={tab === id} onclick={() => toggle(id)}>{label}</button>
						{/each}
					</div>
					{#if !editor}
						<div class="tabs">
							<button type="button" class="tab" onclick={onPlanZones}>
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></svg>
								Plan V2X zones{#if numZones > 0}<span class="badge">{numZones}</span>{/if}
							</button>
							<button type="button" class="tab" onclick={onOpenXosc}>
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 6l6 6-6 6" /><path d="M12 6l6 6-6 6" /></svg>
								OpenSCENARIO
							</button>
						</div>
					{/if}
				</nav>
			</div>
		{/if}
	</div>
</div>

<style>
	/* Slow Roads palette: warm white #F4F2ED and slate #343C3E, each also see-through. */
	.lobby {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: #23262c;
		color: #f4f2ed;
		font-family: 'Space Grotesk', system-ui, sans-serif;
	}
	.backdrop,
	.shade,
	.glow {
		position: absolute;
		inset: 0;
	}
	.backdrop {
		overflow: hidden;
	}
	.bg {
		position: absolute;
		inset: -4%;
		background-size: cover;
		background-position: center 60%;
		opacity: 0;
		animation: xfade 24s linear infinite, drift 24s linear infinite;
	}
	.bg1 { background-image: url('/menu/street.jpg'); animation-delay: -2s; }
	.bg2 { background-image: url('/menu/trucks.jpg'); animation-delay: 6s; }
	.bg3 { background-image: url('/menu/houses.jpg'); animation-delay: 14s; }
	.shade {
		background: linear-gradient(180deg, rgba(35, 38, 44, 0.55) 0%, rgba(35, 38, 44, 0.12) 30%, rgba(35, 38, 44, 0.2) 62%, rgba(35, 38, 44, 0.82) 100%);
	}
	.glow {
		background: radial-gradient(ellipse 55% 38% at 50% 46%, rgba(35, 38, 44, 0.5), rgba(35, 38, 44, 0) 72%);
	}
	@keyframes xfade {
		0% { opacity: 0; }
		6% { opacity: 1; }
		33% { opacity: 1; }
		40% { opacity: 0; }
		100% { opacity: 0; }
	}
	@keyframes drift {
		from { transform: scale(1); }
		to { transform: scale(1.08); }
	}
	@media (prefers-reduced-motion: reduce) {
		.bg { animation: none; }
		.bg1 { opacity: 1; }
	}

	.layout {
		position: relative;
		height: 100%;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		padding: 24px 32px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 22px;
	}
	.wordmark {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.name {
		font-size: 16px;
		font-weight: 500;
		letter-spacing: 0.42em;
	}
	.home,
	.status {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		height: 36px;
		padding: 0 16px;
		border-radius: 36px;
		background: rgba(35, 38, 44, 0.5);
		font-family: 'Sono', monospace;
		font-size: 12.8px;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: #f4f2ed;
		text-decoration: none;
	}
	.home { transition: background 0.1s ease; }
	.home:hover { background: rgba(35, 38, 44, 0.75); }
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #7e7c76;
	}
	.dot-on { background: #6dcff6; }

	.center {
		flex: 1 1 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 18px;
		padding: 24px;
		text-align: center;
	}
	.title {
		margin: 0 -0.3em 0 0;
		font-size: clamp(40px, 6vw, 64px);
		font-weight: 300;
		letter-spacing: 0.3em;
		line-height: 1.1;
		text-shadow: 0 2px 28px rgba(35, 38, 44, 0.55);
	}
	.tagline {
		margin: 0;
		font-size: 19.2px;
		letter-spacing: 0.04em;
		color: rgba(244, 242, 237, 0.94);
		text-shadow: 0 1px 16px rgba(35, 38, 44, 0.6);
	}
	.progress {
		width: 160px;
		height: 2px;
		margin-top: 18px;
		overflow: hidden;
		background: rgba(244, 242, 237, 0.25);
	}
	.progress-bar {
		width: 40%;
		height: 2px;
		background: #f4f2ed;
		animation: slide 1.4s ease-in-out infinite;
	}
	@keyframes slide {
		from { transform: translateX(-100%); }
		to { transform: translateX(250%); }
	}
	.modes {
		display: inline-flex;
		gap: 4px;
		margin-top: 14px;
		padding: 4px;
		border-radius: 52px;
		background: rgba(35, 38, 44, 0.52);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
		max-width: 1100px;
		margin-top: 10px;
	}
	.note {
		margin: 0;
		font-family: 'Sono', monospace;
		font-size: 12.8px;
		letter-spacing: 0.06em;
		color: rgba(244, 242, 237, 0.85);
	}
	.link {
		all: unset;
		cursor: pointer;
		text-decoration: underline;
	}

	/* the controls */
	.tab,
	.seg,
	.ghost,
	.pill,
	.mode,
	.chip,
	.arrow {
		all: unset;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		cursor: pointer;
		font-family: 'Sono', monospace;
		text-transform: uppercase;
		color: #f4f2ed;
	}
	.pill {
		height: 64px;
		margin-top: 6px;
		padding: 0 80px;
		border-radius: 64px;
		background: #f4f2ed;
		color: #343c3e;
		font-size: 16px;
		letter-spacing: 0.14em;
		text-transform: none;
		transition: box-shadow 0.1s ease;
	}
	.pill:hover { box-shadow: 0 0 32px #f4f2ed; }
	.mode {
		height: 44px;
		padding: 0 28px;
		border-radius: 44px;
		font-size: 16px;
		letter-spacing: 0.12em;
		text-transform: none;
		transition: background 0.1s ease;
	}
	.mode:hover { background: rgba(244, 242, 237, 0.125); }
	.mode-on,
	.mode-on:hover {
		background: #f4f2ed;
		color: #343c3e;
	}
	.chip {
		height: 44px;
		padding: 0 16px;
		border-radius: 44px;
		border: 1px solid rgba(244, 242, 237, 0.24);
		background: rgba(35, 38, 44, 0.52);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		font-size: 12.8px;
		letter-spacing: 0.14em;
		transition: background 0.1s ease, border-color 0.1s ease;
	}
	.chip:hover { background: rgba(35, 38, 44, 0.74); }
	.chip-on { border-color: #f4f2ed; }
	.chip-label { color: rgba(244, 242, 237, 0.72); }

	.bottom { position: relative; }
	.panel {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 20px 28px;
		padding: 22px 32px;
		background: rgba(35, 38, 44, 0.42);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
		border-top: 1px solid rgba(244, 242, 237, 0.12);
		animation: fadein 0.3s ease both;
	}
	@keyframes fadein {
		from { opacity: 0; }
		to { opacity: 1; }
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 0 18px;
		background: rgba(35, 38, 44, 0.6);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}
	.tab {
		height: 56px;
		padding: 0 14px;
		font-size: 12.8px;
		letter-spacing: 0.18em;
		color: rgba(244, 242, 237, 0.66);
		transition: color 0.1s ease;
	}
	.tab:hover,
	.tab-on { color: #f4f2ed; }
	.tab-on { box-shadow: inset 0 -2px 0 #f4f2ed; }
	.badge {
		min-width: 20px;
		height: 20px;
		padding: 0 6px;
		box-sizing: border-box;
		border-radius: 20px;
		background: #f4f2ed;
		color: #343c3e;
		font-size: 11px;
		letter-spacing: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.lbl {
		font-family: 'Sono', monospace;
		font-size: 12.8px;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: rgba(244, 242, 237, 0.8);
	}
	.hint {
		margin: 0;
		max-width: 440px;
		padding-bottom: 2px;
		font-size: 16px;
		line-height: 1.45;
		color: rgba(244, 242, 237, 0.92);
	}
	.warn { color: #ff992b; }
	.segs {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
	}
	.seg {
		height: 52px;
		padding: 0 22px;
		font-size: 16px;
		letter-spacing: 0.12em;
		background: rgba(52, 60, 62, 0.78);
		transition: background 0.1s ease;
	}
	.seg:hover { background: rgba(52, 60, 62, 0.94); }
	.seg-on,
	.seg-on:hover {
		background: #f4f2ed;
		color: #343c3e;
	}
	.seg-dim:not(.seg-on) { color: rgba(244, 242, 237, 0.6); }
	.seg:disabled { cursor: wait; opacity: 0.6; }
	.stepper {
		display: flex;
		align-items: center;
		width: 320px;
		max-width: 100%;
		height: 52px;
		background: rgba(52, 60, 62, 0.78);
	}
	.stepper.wide { width: 380px; }
	.arrow {
		flex: 0 0 auto;
		width: 44px;
		height: 52px;
		color: rgba(244, 242, 237, 0.78);
		transition: color 0.1s ease, background 0.1s ease;
	}
	.arrow:hover { color: #f4f2ed; background: rgba(244, 242, 237, 0.08); }
	.arrow:disabled { cursor: default; }
	.val {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: center;
		font-family: 'Sono', monospace;
		font-size: 16px;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	.off {
		opacity: 0.42;
		pointer-events: none;
	}
	.ghost {
		height: 52px;
		padding: 0 20px;
		border: 1px solid rgba(244, 242, 237, 0.55);
		font-size: 12.8px;
		letter-spacing: 0.14em;
		transition: background 0.1s ease;
	}
	.ghost:hover { background: rgba(244, 242, 237, 0.125); }
	.keys {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px 26px;
	}
	.keyrow {
		display: inline-flex;
		align-items: center;
		gap: 10px;
	}
	.key {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 36px;
		height: 36px;
		padding: 0 10px;
		border: 1.5px solid rgba(244, 242, 237, 0.8);
		border-radius: 6px;
		background: rgba(244, 242, 237, 0.12);
		color: #f4f2ed;
		font: 400 12.8px 'Sono', monospace;
	}

	.tab:focus-visible,
	.seg:focus-visible,
	.arrow:focus-visible,
	.ghost:focus-visible,
	.pill:focus-visible,
	.mode:focus-visible,
	.chip:focus-visible,
	.home:focus-visible,
	.link:focus-visible {
		outline: 2px solid #6dcff6;
		outline-offset: 2px;
	}
</style>
