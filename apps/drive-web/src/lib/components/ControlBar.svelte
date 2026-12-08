<script lang="ts">
	// The controls of the driving view: every button named and grouped (panels, camera
	// views, session actions), at the bottom of the HUD column in the start screen's style:
	// pill buttons two per row, or one segmented row where exactly one choice is on.
	import type { RailItem } from '$lib/types';

	export interface ControlSection {
		title: string;
		items: RailItem[];
		/** 'grid' (default): pill buttons two per row; 'segmented': one row, one choice on */
		layout?: 'grid' | 'segmented';
		/** small line under the section (the bird altitude readout) */
		note?: string;
	}

	interface Props {
		sections: ControlSection[];
		footer?: string;
	}

	let { sections, footer = '' }: Props = $props();

	function toneClass(item: RailItem): string {
		if (item.tone === 'danger') return 'sr-btn-danger';
		if (item.tone === 'warn') return 'sr-btn-warn';
		return '';
	}
</script>

<nav class="mt-auto flex flex-col gap-2.5 border-t border-white/10 pt-2.5" data-testid="control-bar" aria-label="Controls">
	{#each sections as section (section.title)}
		<div class="flex flex-col gap-1.5">
			<div class="sr-label">{section.title}</div>
			{#if section.layout === 'segmented'}
				<div class="sr-seg" role="group" aria-label={section.title}>
					{#each section.items as item (item.id)}
						<button type="button" onclick={item.onClick} aria-pressed={item.active ?? false} title={item.title ?? item.label}>
							{item.label}
						</button>
					{/each}
				</div>
			{:else}
				<div class="grid grid-cols-2 gap-1">
					{#each section.items as item, i (item.id)}
						<button
							type="button"
							onclick={item.onClick}
							aria-pressed={item.active ?? false}
							title={item.title ?? item.label}
							class="sr-btn min-h-[28px] min-w-0 justify-start px-2.5 {toneClass(item)} {i === section.items.length - 1 && section.items.length % 2 === 1 ? 'col-span-2' : ''}"
						>
							{#if item.icon}
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d={item.icon} />
								</svg>
							{/if}
							<span class="truncate">{item.label}</span>
						</button>
					{/each}
				</div>
			{/if}
			{#if section.note}
				<div class="text-[10px] text-gray-400" data-testid="control-note">{section.note}</div>
			{/if}
		</div>
	{/each}
	{#if footer}
		<div class="text-[10px] text-gray-500" data-testid="control-footer">{footer}</div>
	{/if}
</nav>
