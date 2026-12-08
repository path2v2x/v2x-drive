<!-- Full-screen loading state in the start screen's style: mono "Loading", a thin moving line, what is loading. -->
<script lang="ts">
	let { label = 'Scene' }: { label?: string } = $props();
</script>

<div class="loading" role="status" aria-live="polite">
	<span class="title">Loading</span>
	<div class="track"><div class="bar"></div></div>
	<span class="what">{label}</span>
</div>

<style>
	.loading {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		background: #f4f2ed;
		color: #343c3e;
		animation: fadein 0.3s ease both;
	}
	.title {
		font-family: 'Sono', monospace;
		font-size: 24px;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
	.track {
		width: 160px;
		height: 2px;
		overflow: hidden;
		background: rgba(52, 60, 62, 0.22);
	}
	.bar {
		width: 40%;
		height: 2px;
		background: #343c3e;
		animation: slide 1.4s ease-in-out infinite;
	}
	.what {
		font-family: 'Sono', monospace;
		font-size: 12.8px;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		color: #5c5a55;
	}
	@keyframes slide {
		from { transform: translateX(-100%); }
		to { transform: translateX(250%); }
	}
	@keyframes fadein {
		from { opacity: 0; }
		to { opacity: 1; }
	}
</style>
