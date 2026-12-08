<!--
	The main keys floating over the road when a drive starts. The page sets `visible` and turns it off
	after a few seconds or at the first drive key; the hints then fade out. All keys: the Keys tab.
-->
<script lang="ts">
	let { visible = true }: { visible?: boolean } = $props();
</script>

<div class="hints" class:gone={!visible} aria-hidden="true" data-testid="key-hints">
	<div class="group">
		<kbd class="key">W</kbd>
		<div class="row"><kbd class="key">A</kbd><kbd class="key">S</kbd><kbd class="key">D</kbd></div>
		<span class="lbl">Drive</span>
	</div>
	<div class="group"><kbd class="key wide">Space</kbd><span class="lbl">Brake</span></div>
	<div class="group"><kbd class="key">R</kbd><span class="lbl">Respawn</span></div>
	<div class="group">
		<div class="row"><kbd class="key">1</kbd><kbd class="key">2</kbd><kbd class="key">3</kbd><kbd class="key">4</kbd></div>
		<span class="lbl">Camera</span>
	</div>
	<div class="group"><kbd class="key">V</kbd><span class="lbl">V2X signal</span></div>
	<div class="group"><kbd class="key">Esc</kbd><span class="lbl">End drive</span></div>
</div>

<style>
	.hints {
		position: absolute;
		/* between the HUD column and the right rail (the page sets both widths) */
		left: var(--hud-w, 0px);
		right: var(--rail-w, 0px);
		top: 22%;
		z-index: 15;
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: center;
		gap: 32px 48px;
		padding: 0 32px;
		pointer-events: none;
		opacity: 1;
		transition: opacity 0.5s ease;
		/* backwards, not both: a held final frame would override .gone and the hints would never fade */
		animation: fadein 0.5s ease backwards;
	}
	.gone {
		opacity: 0;
	}
	.group {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
	}
	.row {
		display: flex;
		gap: 6px;
	}
	.key {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 46px;
		height: 46px;
		padding: 0 12px;
		border: 1.5px solid rgba(244, 242, 237, 0.85);
		border-radius: 6px;
		background: rgba(35, 38, 44, 0.35);
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
		color: #f4f2ed;
		font: 400 16px 'Sono', monospace;
	}
	.wide {
		min-width: 150px;
	}
	.lbl {
		margin-top: 4px;
		font-family: 'Sono', monospace;
		font-size: 12.8px;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: #f4f2ed;
		text-shadow: 0 1px 8px rgba(35, 38, 44, 0.8);
	}
	@keyframes fadein {
		from { opacity: 0; }
		to { opacity: 1; }
	}
</style>
