<script lang="ts">
	import MermaidDiagram from '$lib/components/MermaidDiagram.svelte';

	interface Node {
		title: string;
		detail: string;
		mono?: string;
	}

	interface Host {
		name: string;
		where: string;
		accent: string;
		nodes: Node[];
	}

	const hosts: Host[] = [
		{
			name: 'Your browser',
			where: 'anywhere on the internet',
			accent: 'border-cyan-400/40 bg-cyan-400/5',
			nodes: [
				{ title: 'This website', detail: 'Drive, Editor, Street View Live, Timeline, Demo Videos', mono: 'https://path2v2x.net' },
				{ title: 'Digital twin', detail: 'Twin web UI of Richmond Field Station with replay', mono: 'https://twin.path2v2x.net' },
				{ title: 'DINER', detail: 'CHP critical events, camera map and CCTV snapshots', mono: 'https://data.path2v2x.net' }
			]
		},
		{
			name: 'RFS PC (path-rfs)',
			where: 'Richmond Field Station, UC Berkeley campus network',
			accent: 'border-emerald-400/40 bg-emerald-400/5',
			nodes: [
				{ title: 'nginx + Let’s Encrypt', detail: 'Serves this site and fronts the services below on three hostnames', mono: 'path2v2x.net · twin.path2v2x.net · data.path2v2x.net' },
				{ title: 'CARLA 0.10 (Unreal 5)', detail: 'Richmond Field Station map, Docker container carla-rr-maps, RTX 5080', mono: 'RPC :2000-2002' },
				{ title: 'Drive server', detail: 'Owns the CARLA tick (20 Hz sync mode), the browser cars, cameras, scenarios, the V2X fleet and VOICES slots; publishes state.json and map data', mono: '/ws · /data/' },
				{ title: 'Twin server', detail: 'Mirrors live detections into the twin; keeps 72 h of detection history in SQLite for replay and the Timeline', mono: '/twin · /detections/' },
				{ title: 'Perception (co-perception)', detail: 'YOLOv8 on the four pole cameras, GPS projection of every detection; runs as jpark-co-perception', mono: '127.0.0.1:8091' },
				{ title: 'Camera relay (MediaMTX)', detail: 'Low-latency HLS and 72 h recording playback from the archive NVMe. ch1-ch4 carry the video with detection boxes drawn in, ch1_raw-ch4_raw the plain video, both re-encoded at 10 fps', mono: '/camera/chN/index.m3u8 · /archive/' },
				{ title: 'RSU mirror', detail: 'Real vehicles heard by the RSU, put into CARLA as REAL-CAR and REAL-ERV; started by hand', mono: 'UDP :5400 · ~/rsu-mirror' },
				{ title: 'Event clips', detail: 'Keeps 7 days of footage and detections around detection events', mono: '/mnt/archive/v2x-event-clips' }
			]
		},
		{
			name: 'AWS',
			where: 'PATH AWS account',
			accent: 'border-amber-400/40 bg-amber-400/5',
			nodes: [
				{ title: 'Route 53', detail: 'DNS only: path2v2x.net, www, drive, twin and data all point at the RFS PC' }
			]
		},
		{
			name: 'Field devices',
			where: 'Richmond Field Station pole and intersection, via the PeMS server (128.32.234.154)',
			accent: 'border-fuchsia-400/40 bg-fuchsia-400/5',
			nodes: [
				{ title: '4 × 2560×1920 H.264 cameras', detail: 'One RTSP session per camera into the RFS PC; video never leaves path-rfs', mono: 'ch1 – ch4' },
				{ title: 'Roadside unit (RSU)', detail: 'BSMs from vehicles at the intersection, forwarded by the PeMS server as raw J2735', mono: 'UDP → :5400' }
			]
		}
	];

	const flows = [
		{ from: 'Browser', to: 'nginx (RFS PC)', what: 'Static site: HTML/JS/config.json', how: 'https://path2v2x.net' },
		{ from: 'Browser', to: 'Drive server (RFS PC)', what: 'Drive and editor sessions: controls, HUD, CARLA camera frames', how: 'wss://path2v2x.net/ws' },
		{ from: 'Browser', to: 'Camera relay (RFS PC)', what: 'Live and archived camera video', how: '/camera/chN/index.m3u8 (HLS) · /archive/get (MP4)' },
		{ from: 'Browser', to: 'Twin server (RFS PC)', what: 'Detection history for the Timeline (72 h)', how: '/detections/coverage · /objects · /history' },
		{ from: 'Browser', to: 'Drive server (RFS PC)', what: 'Heartbeat, map data, demo videos', how: '/data/api/state.json · /data/api/map-data.json · /data/demo-videos/' },
		{ from: 'Browser (twin UI)', to: 'Twin server (RFS PC)', what: 'Replay config, events, detection history, archive offsets (HTTP only)', how: 'https://twin.path2v2x.net/detections/… · /archive/' },
		{ from: 'Cameras', to: 'RFS PC', what: 'Raw H.264, one session per camera, into the camera-pipeline demux that feeds perception', how: 'RTSP over TCP' },
		{ from: 'Perception (RFS PC)', to: 'Camera relay (RFS PC)', what: 'Frames with boxes drawn in and plain frames, re-encoded by ffmpeg at 10 fps', how: 'Unix sockets → rtsp://127.0.0.1:8554 (chN, chN_raw)' },
		{ from: 'Perception (RFS PC)', to: 'Twin server (RFS PC)', what: 'Per-camera detections with GPS position (recorded for 72 h) and the annotated frames', how: '127.0.0.1:8091/detections/latest · /tmp/coperception_output.sock' },
		{ from: 'Drive server (RFS PC)', to: 'CARLA (RFS PC)', what: 'World tick, ego control, sensors', how: 'CARLA RPC, localhost:2000' },
		{ from: 'VOICES (dt-core, TENA adapter)', to: 'Drive server (RFS PC)', what: 'Heard V2X messages for the message viewer', how: 'JSON stream 127.0.0.1:8005 · UDP 127.0.0.1:5398' },
		{ from: 'RSU via PeMS', to: 'RSU mirror (RFS PC)', what: 'BSMs: the receiver passes them to the car mover, which moves the cars in CARLA', how: 'UDP :5400 → 127.0.0.1:5401 → CARLA RPC' },
		{ from: 'Event clips (RFS PC)', to: 'Twin server, camera relay', what: 'Detection events and the footage around them, every 10 minutes', how: '127.0.0.1:8190 · 127.0.0.1:9996' },
		{ from: 'SUMO / VOICES / HIL tools', to: 'CARLA (RFS PC)', what: 'Sidecar clients sharing the same world', how: 'CARLA RPC :2000 (see below)' }
	];

	const systemDiagram = `flowchart LR
  browser([Browser])
  cams[/"4 pole cameras<br/>2560x1920 H.264"/]
  rsu[/"RSU via PeMS<br/>BSMs"/]
  subgraph rfs["RFS PC (path-rfs): nginx on :80 and :443, the firewall keeps every other port off the internet"]
    direction LR
    subgraph drive["path2v2x/v2x-drive"]
      web["drive-web<br/>static site<br/>/ /drive /editor /live /timeline"]
      ds["drive-server<br/>:8765 /ws<br/>publishes /data/"]
      carla["CARLA 0.10<br/>:2000 (Docker)"]
      mtx["MediaMTX relay + recorder<br/>:8888 /camera/<br/>:9996 /archive/ (72 h)"]
    end
    subgraph twin["path2v2x/v2x-digital-twin"]
      ts["twin-server<br/>:8865 /twin /drive /camera-feeds<br/>:8190 /detections/ (72 h SQLite)"]
      tw["twin-web (Next)<br/>:5199"]
      clips["event clips<br/>7 days around events"]
    end
    subgraph jp["co-perception and camera (jpark)"]
      demux["camera-pipeline demux"]
      perc["jpark-co-perception<br/>:8091 /detections/latest"]
      relay["bbox + raw relays<br/>ffmpeg, 10 fps"]
    end
    subgraph rm["rsu-mirror (started by hand)"]
      rx["bsm_receiver<br/>UDP :5400"]
      mover["car_mover"]
    end
  end
  cams -->|RTSP, one session per camera| demux
  demux --> perc
  perc -->|annotated and plain frames| relay
  relay -->|RTSP :8554| mtx
  perc -->|10 Hz poll, frames socket| ts
  rsu -->|UDP| rx
  rx -->|UDP :5401| mover
  mover -->|RPC| carla
  ds -->|RPC| carla
  ds -->|/detections/history| ts
  tw -->|HTTP /detections/| ts
  clips --> ts
  clips --> mtx
  browser -->|https://path2v2x.net| web
  browser -->|/ws| ds
  browser -->|/camera/ /archive/| mtx
  browser -->|/detections/| ts
  browser -->|https://twin.path2v2x.net| tw`;

	interface RepoRow {
		repo: string;
		url: string;
		owns: string;
		deploy: string;
	}

	const repos: RepoRow[] = [
		{
			repo: 'path2v2x/v2x-drive',
			url: 'https://github.com/path2v2x/v2x-drive',
			owns: 'This site (apps/drive-web), the CARLA drive server (apps/drive-server), the MediaMTX config and 72 h recorder (scripts/ops/camera-relay), the path2v2x.net nginx vhost (scripts/ops/nginx), the firewall (scripts/ops/v2x-firewall.sh), CARLA and drive systemd units.',
			deploy: 'scripts/deploy.sh [--server]'
		},
		{
			repo: 'path2v2x/v2x-digital-twin',
			url: 'https://github.com/path2v2x/v2x-digital-twin',
			owns: 'The twin server (apps/twin-server: detection history, replay, the event-clips job), the twin web UI (apps/twin-web, Next), the twin.path2v2x.net vhost (deploy/nginx-twin.conf), the calibrated camera rig (config/drive-rigs), the twin-web unit and env template (deploy/). It carries SimForge as a frozen vendored fork.',
			deploy: 'scripts/deploy.sh [--perception] [--web]'
		},
		{
			repo: 'path2v2x/co-perception',
			url: 'https://github.com/path2v2x/co-perception',
			owns: 'The perception code: NVDEC ingest from the demux sockets, YOLOv8 + BoT-SORT, ground-plane projection to GPS, the /detections/latest endpoint, the relays that draw the boxes into the video, and the live viewer. It runs from its author’s checkout as jpark-co-perception, jpark-bbox-relay@0-3, jpark-raw-relay@0-3 and jpark-perception-ws. The camera demux is a separate camera project run by the same author.',
			deploy: 'by its author (jpark-* units)'
		},
		{
			repo: 'usdot-fhwa-stol/distributed-testing',
			url: 'https://github.com/usdot-fhwa-stol/distributed-testing',
			owns: 'VOICES distributed testing: the dt-core container, the TENA adapter and the scenario files that name the PATH slots (PATH-BG-1..10, PATH-M-1). Checked out in ~/distributed-testing.',
			deploy: 'dt CLI on the RFS PC'
		},
		{
			repo: 'SimForgeinc/simforge-oss',
			url: 'https://github.com/SimForgeinc/simforge-oss',
			owns: 'The open-source simulation engine. v2x-digital-twin vendors it as pinned tarballs, a frozen fork: nothing is fetched from it or sent back upstream.',
			deploy: 'none (vendored)'
		}
	];

	interface RouteRow {
		route: string;
		backend: string;
		repo: string;
	}

	const driveRoutes: RouteRow[] = [
		{ route: '/  /drive  /editor  /live  /timeline  /demo-videos  /architecture', backend: 'Static build in /var/www/v2x-drive (apps/drive-web); config.json ships with the build and is root-relative', repo: 'v2x-drive' },
		{ route: '/ws', backend: 'drive-server WebSocket, 127.0.0.1:8765 (CARLA drive and editor sessions)', repo: 'v2x-drive' },
		{ route: '/data/api/state.json  /data/api/map-data.json  /data/snapshots/', backend: 'Files the drive server writes to /var/www/v2x-drive-data every few seconds', repo: 'v2x-drive' },
		{ route: '/data/demo-videos/', backend: 'Same directory, nginx JSON autoindex', repo: 'v2x-drive' },
		{ route: '/camera/chN/index.m3u8', backend: 'MediaMTX low-latency HLS, 127.0.0.1:8888 (chN with boxes drawn in, chN_raw plain)', repo: 'v2x-drive' },
		{ route: '/archive/list  /archive/get', backend: 'MediaMTX playback server over the 72 h recordings, 127.0.0.1:9996', repo: 'v2x-drive' },
		{ route: '/detections/coverage  /objects  /history', backend: 'twin-server detection history, 127.0.0.1:8190 (the Timeline reads the twin’s 72 h store)', repo: 'v2x-digital-twin' },
		{ route: '/perception  /perception/', backend: 'co-perception live viewer, static files in /var/www/v2x-perception', repo: 'co-perception' },
		{ route: '/perception/ws', backend: 'jpark-perception-ws (ws_broadcast_server.py), 127.0.0.1:8766', repo: 'co-perception' },
		{ route: '/ss4a', backend: 'SS4A EVR workflow page, /var/www/ss4a', repo: 'tince (joshuam)' },
		{ route: '/diner  /camera-map', backend: '301 to data.path2v2x.net', repo: 'tince (joshuam)' }
	];

	const twinRoutes: RouteRow[] = [
		{ route: '/  /review  /_next/  /api/', backend: 'Twin web UI (apps/twin-web, next start), 127.0.0.1:5199; /dashboard/drive is a 301 to /', repo: 'v2x-digital-twin' },
		{ route: '/dev', backend: 'Review build of the twin web UI (jpark-twin-web-dev), 127.0.0.1:5299', repo: 'v2x-digital-twin' },
		{ route: '/twin  /drive  /camera-feeds', backend: 'twin-server WebSockets, 127.0.0.1:8865 (truth frames, drive commands, multiplexed camera JPEGs)', repo: 'v2x-digital-twin' },
		{ route: '/health  /streams/chN.mjpg  /detections/', backend: 'twin-server HTTP, 127.0.0.1:8190 (coverage, objects, history, events, replay-config, archive-offsets, latest)', repo: 'v2x-digital-twin' },
		{ route: '/drive-rigs/richmond.json', backend: 'Calibrated pole-camera rig served from config/drive-rigs', repo: 'v2x-digital-twin' },
		{ route: '/map-bundles/  /catalog/', backend: 'Richmond Field Station 3D bundle in /var/www/v2x-twin-map-bundles, actor models (GLB) in /var/www/v2x-twin-catalog', repo: 'v2x-digital-twin' },
		{ route: '/camera/  /archive/', backend: 'Same MediaMTX relay as above (twin replay video)', repo: 'v2x-drive' }
	];

	const dataRoutes: RouteRow[] = [
		{ route: '/  /diner/', backend: 'DINER portal, static files in /var/www/diner (/ redirects to /diner/)', repo: 'tince (joshuam)' },
		{ route: '/diner/api/', backend: 'tince-api (CHP critical events), 127.0.0.1:8770', repo: 'tince (joshuam)' },
		{ route: '/cameras/  /cameras/backend/', backend: 'Camera map: static files in /var/www/cameras, backend tince-camera-map on 127.0.0.1:8771', repo: 'tince (joshuam)' }
	];

	const routeTables = [
		{ host: 'path2v2x.net', note: 'www redirects here; drive.path2v2x.net is an alias. Vhost: v2x-drive/scripts/ops/nginx/v2x-drive-public.conf', rows: driveRoutes },
		{ host: 'twin.path2v2x.net', note: 'Vhost: v2x-digital-twin/deploy/nginx-twin.conf', rows: twinRoutes },
		{ host: 'data.path2v2x.net', note: 'Vhost data-path2v2x with its own certificate; the CCTV clip and snapshot jobs run as tince-* units', rows: dataRoutes }
	];
</script>

<svelte:head>
	<title>V2X Drive Architecture</title>
</svelte:head>

<div class="sr-theme flex h-screen flex-col overflow-hidden bg-gray-950 font-sans">
	<header class="flex h-14 shrink-0 items-center justify-between border-b border-gray-800 bg-gray-950/80 px-4 backdrop-blur-sm">
		<a href="/" class="flex items-center gap-3" aria-label="V2X home">
			<img src="/logo.png" alt="V2X logo" class="h-8" />
			<div>
				<h1 class="font-display text-sm font-semibold tracking-[0.3em] text-white">V2X</h1>
				<p class="font-mono text-[10px] uppercase tracking-[0.16em] text-gray-400">Richmond Field Station</p>
			</div>
		</a>
		<a
			href="/"
			class="rounded-full border border-gray-700/70 bg-gray-900 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-gray-300 transition-colors hover:border-gray-600 hover:text-white"
		>
			&larr; Home
		</a>
	</header>

	<main class="min-h-0 flex-1 overflow-y-auto">
		<div class="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-6">
			<div class="space-y-2">
				<p class="font-mono text-xs uppercase tracking-[0.3em] text-gray-400">System overview</p>
				<h1 class="font-display text-3xl font-light tracking-[0.2em] text-white">architecture</h1>
				<p class="max-w-3xl text-sm text-gray-400">
					Everything runs on one workstation at Richmond Field Station (the RFS PC): this website, the CARLA drive
					server, the digital twin, perception, the camera relay and the RSU mirror. The browser talks to that one
					host; AWS only holds DNS.
				</p>
			</div>

			<!-- Diagram -->
			<section class="space-y-3">
				<div class="grid gap-4 lg:grid-cols-4">
					{#each hosts as host}
						<div class={`flex flex-col gap-3 rounded-3xl border p-4 ${host.accent}`}>
							<div>
								<h2 class="text-sm font-semibold text-white">{host.name}</h2>
								<p class="text-[11px] text-gray-400">{host.where}</p>
							</div>
							{#each host.nodes as node}
								<div class="rounded-2xl border border-gray-800 bg-gray-950/80 px-3 py-2.5">
									<p class="text-sm font-medium text-white">{node.title}</p>
									<p class="text-xs text-gray-400">{node.detail}</p>
									{#if node.mono}
										<p class="mt-1 font-mono text-[11px] text-cyan-200/80">{node.mono}</p>
									{/if}
								</div>
							{/each}
						</div>
					{/each}
				</div>
				<p class="text-xs text-gray-400">
					Browser &rarr; RFS PC for everything: this site, drive sessions, the twin, detection history, and both live and 72-hour (3-day) archived camera video;
					cameras and the RSU &rarr; RFS PC through the PeMS server. The only cloud dependency left is DNS.
				</p>
			</section>

			<!-- Connections -->
			<section class="space-y-3">
				<h2 class="text-lg font-semibold text-white">Who talks to whom</h2>
				<div class="overflow-x-auto rounded-3xl border border-gray-800 bg-gray-900/70">
					<table class="w-full text-left text-sm">
						<thead class="border-b border-gray-800 font-mono text-[11px] uppercase tracking-[0.16em] text-gray-400">
							<tr>
								<th class="px-4 py-3">From</th>
								<th class="px-4 py-3">To</th>
								<th class="px-4 py-3">What</th>
								<th class="px-4 py-3">How</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-gray-800/80 text-gray-300">
							{#each flows as flow}
								<tr>
									<td class="px-4 py-2.5 whitespace-nowrap text-white">{flow.from}</td>
									<td class="px-4 py-2.5 whitespace-nowrap text-white">{flow.to}</td>
									<td class="px-4 py-2.5">{flow.what}</td>
									<td class="px-4 py-2.5 font-mono text-xs text-cyan-200/80">{flow.how}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<!-- System diagram -->
			<section class="space-y-3">
				<h2 class="text-lg font-semibold text-white">How the pieces fit</h2>
				<p class="max-w-3xl text-sm text-gray-400">
					Boxes are processes on the RFS PC grouped by who owns them. nginx on ports 80 and 443 is the only service
					meant for the internet; services that bind every interface (drive server, twin, CARLA) are kept off it by the
					firewall. Arrows inside the RFS PC are loopback ports or Unix sockets.
				</p>
				<MermaidDiagram title="Repositories, processes, and routes" source={systemDiagram} />
			</section>

			<!-- Repositories -->
			<section class="space-y-3">
				<h2 class="text-lg font-semibold text-white">Repositories: what lives where</h2>
				<div class="overflow-x-auto rounded-3xl border border-gray-800 bg-gray-900/70">
					<table class="w-full text-left text-sm">
						<thead class="border-b border-gray-800 font-mono text-[11px] uppercase tracking-[0.16em] text-gray-400">
							<tr>
								<th class="px-4 py-3">Repository</th>
								<th class="px-4 py-3">Owns</th>
								<th class="px-4 py-3">Deploy</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-gray-800/80 text-gray-300">
							{#each repos as row}
								<tr>
									<td class="px-4 py-2.5 align-top whitespace-nowrap">
										<a class="text-cyan-300 hover:underline" href={row.url} target="_blank" rel="noreferrer">{row.repo}</a>
									</td>
									<td class="px-4 py-2.5 align-top">{row.owns}</td>
									<td class="px-4 py-2.5 align-top font-mono text-xs whitespace-nowrap text-cyan-200/80">{row.deploy}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<p class="text-xs text-gray-400">
					Rule of thumb: <span class="text-gray-300">v2x-drive</span> owns everything under path2v2x.net plus the shared camera relay;
					<span class="text-gray-300">v2x-digital-twin</span> owns everything under twin.path2v2x.net plus the detection history;
					<span class="text-gray-300">co-perception</span> is the only perception implementation.
					The two cross-repo routes are <span class="font-mono text-cyan-200/80">/detections/</span> on the drive host and
					<span class="font-mono text-cyan-200/80">/camera/ /archive/</span> on the twin host; both are read-only proxies to loopback ports.
					Not in any repository: <span class="font-mono text-cyan-200/80">~/rsu-mirror</span> (RSU mirror),
					<span class="font-mono text-cyan-200/80">~/sumo-bg</span> and <span class="font-mono text-cyan-200/80">~/aimsun-bg</span> (background traffic),
					and the jpark-*, camera-*, v2x-event-clips and tince-* units.
				</p>
			</section>

			<!-- Routes -->
			<section class="grid gap-6 lg:grid-cols-2">
				{#each routeTables as table}
					<div class="space-y-3">
						<div>
							<h2 class="text-lg font-semibold text-white">Routes on {table.host}</h2>
							<p class="text-xs text-gray-400">{table.note}</p>
						</div>
						<div class="overflow-x-auto rounded-3xl border border-gray-800 bg-gray-900/70">
							<table class="w-full text-left text-sm">
								<thead class="border-b border-gray-800 font-mono text-[11px] uppercase tracking-[0.16em] text-gray-400">
									<tr>
										<th class="px-4 py-3">Route</th>
										<th class="px-4 py-3">Backend</th>
										<th class="px-4 py-3">Repo</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-gray-800/80 text-gray-300">
									{#each table.rows as row}
										<tr>
											<td class="px-4 py-2.5 align-top font-mono text-xs text-cyan-200/80">{row.route}</td>
											<td class="px-4 py-2.5 align-top">{row.backend}</td>
											<td class="px-4 py-2.5 align-top whitespace-nowrap text-white">{row.repo}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</div>
				{/each}
			</section>

			<!-- Developer guide -->
			<section class="space-y-4 rounded-3xl border border-gray-800 bg-gray-900/70 p-5">
				<h2 class="text-lg font-semibold text-white">Developer guide</h2>
				<div class="grid gap-6 lg:grid-cols-2">
					<div class="space-y-3 text-sm text-gray-300">
						<h3 class="text-sm font-semibold text-white">Run this site locally</h3>
						<pre class="overflow-x-auto rounded-2xl border border-gray-800 bg-gray-950 px-4 py-3 font-mono text-xs text-gray-200">git clone https://github.com/path2v2x/v2x-drive
cd v2x-drive/apps/drive-web
npm ci && npm run dev        # http://localhost:5173</pre>
						<p class="text-gray-400">
							The dev server proxies <span class="font-mono text-cyan-200/80">/ws /camera /archive /detections /data</span> to the
							production host, so <span class="font-mono text-cyan-200/80">static/config.json</span> stays root-relative everywhere.
							Set <span class="font-mono text-cyan-200/80">DRIVE_PROXY_TARGET</span> to point at another nginx.
						</p>
						<h3 class="pt-2 text-sm font-semibold text-white">Run the twin locally</h3>
						<pre class="overflow-x-auto rounded-2xl border border-gray-800 bg-gray-950 px-4 py-3 font-mono text-xs text-gray-200">git clone https://github.com/path2v2x/v2x-digital-twin
cd v2x-digital-twin && pnpm install
pnpm --dir apps/twin-server start   # WS :8765, HTTP :8090
pnpm --dir apps/twin-server test
pnpm dev:web                        # twin web UI, http://localhost:5199</pre>
						<p class="text-gray-400">
							The web UI reads <span class="font-mono text-cyan-200/80">NEXT_PUBLIC_TWIN_MAP_MANIFEST_URL</span>,
							<span class="font-mono text-cyan-200/80">NEXT_PUBLIC_TWIN_MAP_LANES_URL</span>,
							<span class="font-mono text-cyan-200/80">NEXT_PUBLIC_TWIN_CAMERA_RIGS_URL</span>,
							<span class="font-mono text-cyan-200/80">NEXT_PUBLIC_TWIN_HOME_URL</span> and
							<span class="font-mono text-cyan-200/80">TWIN_DEV_UPSTREAM</span>.
						</p>
					</div>
					<div class="space-y-3 text-sm text-gray-300">
						<h3 class="text-sm font-semibold text-white">Deploy</h3>
						<pre class="overflow-x-auto rounded-2xl border border-gray-800 bg-gray-950 px-4 py-3 font-mono text-xs text-gray-200"># push main first; each script fast-forwards the RFS PC checkout
v2x-drive/scripts/deploy.sh             # site + nginx
v2x-drive/scripts/deploy.sh --server    # + drive server (refuses mid-session)
v2x-digital-twin/scripts/deploy.sh      # twin server + units + nginx
v2x-digital-twin/scripts/deploy.sh --web

# the site alone, from the RFS PC as path (no root needed)
rsync -a apps/drive-web/build/ /var/www/v2x-drive/</pre>
						<p class="text-gray-400">
							The deploy scripts need root SSH to the RFS PC over Tailscale; their default DEPLOY_HOST is the old address
							100.126.56.83 (now 100.95.141.76). They install the tracked units and vhosts, restart the service and fail
							on a bad health check. Rollback is a revert plus the same command.
							<span class="text-gray-200">Careful:</span> the live vhosts have edits the tracked files lack
							(<span class="font-mono text-cyan-200/80">/ss4a</span> and the data.path2v2x.net redirects on path2v2x.net,
							<span class="font-mono text-cyan-200/80">/dev</span> on the twin host), so a deploy script overwrites them until they are committed.
							<span class="font-mono text-cyan-200/80">--perception</span> restarts the old v2x-perception unit, which is disabled;
							perception runs as jpark-co-perception.
						</p>
						<h3 class="pt-2 text-sm font-semibold text-white">Adding something</h3>
						<ul class="list-disc space-y-1.5 pl-5 text-gray-400">
							<li>A new page on this site: add a route under <span class="font-mono text-cyan-200/80">apps/drive-web/src/routes</span>; no server change.</li>
							<li>A new backend on path2v2x.net: bind it to loopback, add a <span class="font-mono text-cyan-200/80">location</span> to the tracked vhost, add a key to <span class="font-mono text-cyan-200/80">runtime-config.ts</span>, deploy.</li>
							<li>Something the twin needs: it belongs in v2x-digital-twin (server or web UI). SimForge is a frozen vendored fork; nothing goes upstream.</li>
							<li>Perception changes go to co-perception, which runs from its author&rsquo;s checkout under the jpark-* units.</li>
							<li>Keep /etc and /var/www in step with the tracked files. Edit the tracked file and deploy rather than editing on the RFS PC; the drifts listed above came from hand edits.</li>
						</ul>
						<h3 class="pt-2 text-sm font-semibold text-white">Where state lives</h3>
						<ul class="list-disc space-y-1.5 pl-5 text-gray-400">
							<li><span class="font-mono text-cyan-200/80">/mnt/archive/v2x-camera/recordings</span>: 72 h of video, a guard timer deletes the oldest segments to keep 60 GB free.</li>
							<li><span class="font-mono text-cyan-200/80">/mnt/archive/v2x-event-clips</span>: footage and detections around events, 7 days (clips.sqlite).</li>
							<li><span class="font-mono text-cyan-200/80">/var/lib/v2x-twin/detections.sqlite</span>: 72 h of detections.</li>
							<li><span class="font-mono text-cyan-200/80">/var/www/v2x-drive-data</span>: drive-server publications and demo videos.</li>
							<li><span class="font-mono text-cyan-200/80">~/rsu-mirror/recordings</span>: raw BSMs of real drives, 500 MB at most.</li>
							<li>Nothing in the cloud except the Route 53 zone.</li>
						</ul>
					</div>
				</div>
			</section>

			<!-- Connecting external simulators -->
			<section class="grid gap-6 lg:grid-cols-2">
				<div class="space-y-4 rounded-3xl border border-gray-800 bg-gray-900/70 p-5">
					<h2 class="text-lg font-semibold text-white">Connecting SUMO (or any CARLA client)</h2>
					<p class="text-sm text-gray-400">
						CARLA on the RFS PC is one shared world. External tools attach as <span class="text-white">sidecar clients</span>
						on the standard CARLA RPC port; the drive server keeps owning the browser session and the simulation tick.
					</p>
					<ol class="list-decimal space-y-3 pl-5 text-sm text-gray-300">
						<li>
							<span class="text-white">Get network access.</span> Port 2000 is not open to the public internet.
							Either run your client on the RFS PC itself, or join the PATH Tailscale network (ask the V2X team for an invite)
							and use the RFS PC's Tailscale address.
						</li>
						<li>
							<span class="text-white">Point your client at CARLA.</span>
							<pre class="mt-2 overflow-x-auto rounded-2xl border border-gray-800 bg-gray-950 px-4 py-3 font-mono text-xs text-gray-200">On the RFS PC:        host=localhost         port=2000
Over Tailscale:       host=100.95.141.76     port=2000

# Python (CARLA 0.10 PythonAPI)
client = carla.Client(host, 2000)
client.set_timeout(10.0)
world = client.get_world()   # Richmond_Field_Station_Richmond_CA

# SUMO co-simulation (CARLA Co-Simulation/Sumo)
python run_synchronization.py your_network.sumocfg --carla-host $HOST --carla-port 2000</pre>
						</li>
						<li>
							<span class="text-white">Do not take over the tick.</span> The drive server already runs CARLA in synchronous
							mode at 20 Hz. Sidecar clients must not switch the world to their own synchronous settings or call
							<span class="font-mono text-cyan-200/80">world.tick()</span>; spawn, read and update actors only.
							Use a distinct <span class="font-mono text-cyan-200/80">role_name</span> for your actors so they are not
							mistaken for drive-owned vehicles.
						</li>
						<li>
							<span class="text-white">Coordinate with the restarts.</span> CARLA and the drive server restart at 04:00
							Pacific unless a drive session, a DT session (CARLAtenaAdapter) or a dt-core, feed-bridge or sumo-bg container
							is running. A watchdog also restarts both within minutes when CARLA crashes or hangs, so long-running clients
							should reconnect automatically.
						</li>
					</ol>
					<p class="text-sm text-gray-400">
						Background traffic on the RFS PC itself: <span class="font-mono text-cyan-200/80">~/sumo-bg</span> runs a SUMO bridge in
						a container named sumo-bg that moves the PATH-BG slot cars, started and stopped from the editor&rsquo;s Background traffic
						control; <span class="font-mono text-cyan-200/80">~/aimsun-bg</span> feeds Aimsun traffic through a feed-bridge container.
					</p>
				</div>

				<div class="space-y-4 rounded-3xl border border-gray-800 bg-gray-900/70 p-5">
					<h2 class="text-lg font-semibold text-white">Distributed testing (VOICES)</h2>
					<p class="text-sm text-gray-400">
						For cross-institution distributed testing, PATH exposes this CARLA world through the VOICES Docker portal.
						The VOICES container (dt-core) runs on the RFS PC next to CARLA with host networking, so a direct SUMO connection
						(left) and a VOICES connection can run at the same time on the same world.
					</p>
					<p class="text-sm text-gray-400">
						VOICES also feeds the drive server: dt-core&rsquo;s JSON streamer connects to
						<span class="font-mono text-cyan-200/80">127.0.0.1:8005</span> and the TENA V2X adapter sends to
						<span class="font-mono text-cyan-200/80">UDP 127.0.0.1:5398</span>, which the drive page&rsquo;s V2X message viewer shows.
						A browser car can publish under a scenario slot (PATH-BG-x), and the V2X fleet&rsquo;s ambulance under PATH-M-1.
					</p>
					<div class="rounded-2xl border border-gray-800 bg-gray-950 px-4 py-3 text-xs text-gray-300">
						<p><span class="text-white">One CARLA, many clients:</span> drive server (browser), SUMO, VOICES portal, HIL tools, the RSU mirror.</p>
						<p class="mt-1">
							<span class="text-white">Public:</span> nginx on 80 and 443, SSH on 22.
							<span class="text-white">Dropped on the public interface</span> by the firewall: CARLA 2000-2002, the drive WebSocket 8765,
							the twin (5199, 8190, 8865), MediaMTX (8554, 8888) and the Sunshine ports.
						</p>
					</div>
					<h3 class="pt-2 text-sm font-semibold text-white">Source code</h3>
					<ul class="space-y-1 text-sm">
						<li><a class="text-cyan-300 hover:underline" href="https://github.com/path2v2x/v2x-drive" target="_blank" rel="noreferrer">path2v2x/v2x-drive</a> <span class="text-gray-400">· this site, the drive server, deployment</span></li>
						<li><a class="text-cyan-300 hover:underline" href="https://github.com/path2v2x/v2x-digital-twin" target="_blank" rel="noreferrer">path2v2x/v2x-digital-twin</a> <span class="text-gray-400">· twin server and twin web UI</span></li>
						<li><a class="text-cyan-300 hover:underline" href="https://github.com/path2v2x/co-perception" target="_blank" rel="noreferrer">path2v2x/co-perception</a> <span class="text-gray-400">· camera perception</span></li>
						<li><a class="text-cyan-300 hover:underline" href="https://github.com/usdot-fhwa-stol/distributed-testing" target="_blank" rel="noreferrer">usdot-fhwa-stol/distributed-testing</a> <span class="text-gray-400">· VOICES distributed testing</span></li>
						<li><a class="text-cyan-300 hover:underline" href="https://github.com/SimForgeinc/simforge-oss" target="_blank" rel="noreferrer">SimForgeinc/simforge-oss</a> <span class="text-gray-400">· simulation engine the twin vendors</span></li>
					</ul>
				</div>
			</section>
		</div>
	</main>
</div>
