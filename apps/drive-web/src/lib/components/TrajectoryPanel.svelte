<script lang="ts">
	import { onMount } from 'svelte';
	import {
		trajectoryList,
		trajectoryStatus,
		requestTrajectories,
		uploadTrajectory,
		startTrajectory,
		stopTrajectory,
		requestTrajectoryStatus,
	} from '$lib/stores/driveSocket';

	interface Props {
		onClose: () => void;
	}

	let { onClose }: Props = $props();

	let selectedFile = $state<string>('');
	let uploadName = $state<string>('');
	let uploading = $state(false);
	let lastResult = $state<string>('');
	let statusInterval: ReturnType<typeof setInterval> | null = null;
	let fileInput: HTMLInputElement | null = $state(null);

	onMount(() => {
		requestTrajectories();
		statusInterval = setInterval(() => {
			if ($trajectoryStatus.active) requestTrajectoryStatus();
		}, 1000);
		return () => {
			if (statusInterval) clearInterval(statusInterval);
		};
	});

	$effect(() => {
		// Default to first available trajectory once the list arrives
		if (!selectedFile && $trajectoryList.length > 0) {
			selectedFile = $trajectoryList[0].file;
		}
	});

	async function handleFile(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		uploading = true;
		lastResult = '';
		try {
			const text = await file.text();
			const data = JSON.parse(text);
			if (!Array.isArray(data)) throw new Error('Trajectory JSON must be a list');
			const name = uploadName.trim() || file.name.replace(/\.json$/i, '');
			uploadTrajectory(name, data);
			lastResult = `Uploaded ${name}`;
			uploadName = '';
		} catch (e) {
			lastResult = `Upload failed: ${(e as Error).message}`;
		} finally {
			uploading = false;
			if (fileInput) fileInput.value = '';
		}
	}

	function start() {
		if (!selectedFile) return;
		startTrajectory(selectedFile);
		lastResult = `Starting ${selectedFile}...`;
	}

	function stop() {
		stopTrajectory();
		lastResult = 'Stopped';
	}

	let progressPct = $derived(() => {
		const s = $trajectoryStatus;
		if (!s.active || !s.duration) return 0;
		return Math.min(100, ((s.elapsed ?? 0) / s.duration) * 100);
	});
</script>

<div class="sr-panel absolute bottom-16 right-2 z-30 w-72 overflow-hidden pointer-events-auto flex flex-col">
	<!-- Header -->
	<div class="px-3 py-2 border-b border-white/10 flex items-center justify-between">
		<span class="sr-panel-title">Trajectory</span>
		<button onclick={onClose} class="sr-close" aria-label="Close">&times;</button>
	</div>

	<!-- Picker + Start/Stop -->
	<div class="p-2.5 flex flex-col gap-2">
		<label class="sr-label" for="traj-select">Available</label>
		<select
			id="traj-select"
			bind:value={selectedFile}
			disabled={$trajectoryList.length === 0 || $trajectoryStatus.active}
			class="sr-input"
		>
			{#each $trajectoryList as t}
				<option value={t.file}>{t.file} ({t.samples})</option>
			{/each}
			{#if $trajectoryList.length === 0}
				<option value="">No trajectories</option>
			{/if}
		</select>

		<div class="flex gap-1.5">
			<button
				onclick={start}
				disabled={!selectedFile || $trajectoryStatus.active}
				class="sr-btn sr-btn-primary flex-1"
			>
				Start
			</button>
			<button
				onclick={stop}
				disabled={!$trajectoryStatus.active}
				class="sr-btn sr-btn-danger flex-1"
			>
				Stop
			</button>
		</div>
	</div>

	<!-- Status / progress -->
	{#if $trajectoryStatus.active}
		<div class="px-2 pb-2 flex flex-col gap-1">
			<div class="flex items-center justify-between text-[10px] text-gray-400">
				<span>{$trajectoryStatus.name ?? '?'}</span>
				<span class="font-mono">
					{($trajectoryStatus.elapsed ?? 0).toFixed(1)} / {($trajectoryStatus.duration ?? 0).toFixed(1)}s
				</span>
			</div>
			<div class="h-1 bg-gray-800 rounded overflow-hidden">
				<div class="h-full bg-gray-100 transition-all" style="width: {progressPct()}%"></div>
			</div>
			{#if $trajectoryStatus.finished}
				<span class="text-[10px] text-amber-400">Reached end of path — vehicle stopped</span>
			{/if}
		</div>
	{/if}

	<!-- Upload -->
	<div class="border-t border-white/10 p-2 flex flex-col gap-1.5">
		<label class="sr-label" for="traj-upload-name">Upload JSON</label>
		<input
			id="traj-upload-name"
			type="text"
			placeholder="(optional name)"
			bind:value={uploadName}
			disabled={uploading}
			class="sr-input"
		/>
		<input
			bind:this={fileInput}
			type="file"
			accept="application/json,.json"
			onchange={handleFile}
			disabled={uploading}
			class="text-[10px] text-gray-400 file:mr-2 file:cursor-pointer file:rounded-full file:border file:border-solid file:border-white/20 file:bg-transparent file:px-3 file:py-1.5 file:font-mono file:text-[10px] file:uppercase file:tracking-[0.12em] file:text-gray-100 hover:file:bg-white/10"
		/>
	</div>

	<!-- Footer -->
	{#if lastResult}
		<div class="px-2.5 py-1.5 border-t border-white/10 text-[10px] text-gray-400">{lastResult}</div>
	{/if}
</div>
