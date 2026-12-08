import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import type { ComponentProps } from 'svelte';
import DriveLobby from '$lib/components/DriveLobby.svelte';
import KeyHints from '$lib/components/KeyHints.svelte';
import LoadingScreen from '$lib/components/LoadingScreen.svelte';
import { DRIVE_KEYS } from '$lib/driveKeys';
import type { VoicesSlot } from '$lib/types';

function slot(name: string, state: VoicesSlot['state'] = 'free'): VoicesSlot {
	return { name, vehicle_type: 'vehicle.nissan.patrol', bsm_id: '11111111', emergency: false, state, holder: '', actor_id: null };
}

type LobbyProps = ComponentProps<typeof DriveLobby>;

function props(over: Partial<LobbyProps> = {}): LobbyProps {
	return {
		connected: true,
		maps: [
			{ id: 'richmond', label: 'Richmond', map_name: 'Richmond_Field_Station_Richmond_CA' },
			{ id: 'san_ramon', label: 'San Ramon', map_name: 'San_Ramon_P1_Roads' }
		],
		selectedMap: 'richmond',
		mapBusy: false,
		onMapSwitch: vi.fn(),
		vehicles: [
			{ id: 'vehicle.lincoln.mkz', name: 'Lincoln Mkz', wheels: 4 },
			{ id: 'vehicle.bh.crossbike', name: 'Bh Crossbike', wheels: 2 }
		],
		selectedVehicle: 'vehicle.lincoln.mkz',
		onSelectVehicle: vi.fn(),
		inputMode: 'keyboard',
		gamepad: false,
		onInputMode: vi.fn(),
		onCalibrate: vi.fn(),
		voicesAvailable: true,
		voicesSlots: [slot('PATH-BG-1'), slot('PATH-BG-2', 'fleet'), slot('PATH-BG-3')],
		voicesEnabled: false,
		voicesSlot: 'PATH-BG-1',
		voicesHint: 'Local only: the car is invisible to the VOICES network.',
		voicesBlocked: false,
		slotLabel: (s: VoicesSlot) => s.state,
		onVoicesEnabled: vi.fn(),
		onVoicesSlot: vi.fn(),
		scenarios: [{ name: 'hello', file: 'hello.json', object_count: 0, zone_count: 3 }],
		selectedScenario: '',
		onSelectScenario: vi.fn(),
		onDeleteScenario: vi.fn(),
		numZones: 0,
		onClearZones: vi.fn(),
		onPlanZones: vi.fn(),
		onOpenXosc: vi.fn(),
		pendingSpawn: null,
		onForgetSpawn: vi.fn(),
		onStart: vi.fn(),
		...over
	};
}

const chip = (name: RegExp) => within(screen.getByRole('main')).getByRole('button', { name });
const tab = (name: RegExp) => within(screen.getByRole('navigation')).getByRole('button', { name });

describe('DriveLobby', () => {
	it('shows only a connecting line until the drive server answers', () => {
		render(DriveLobby, { props: props({ connected: false }) });
		expect(screen.getByText('Connecting to the drive server')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'start driving' })).toBeNull();
		expect(screen.queryByRole('navigation')).toBeNull();
	});

	it('starts a drive from the big button', async () => {
		const p = props();
		render(DriveLobby, { props: p });
		await fireEvent.click(screen.getByRole('button', { name: 'start driving' }));
		expect(p.onStart).toHaveBeenCalledTimes(1);
	});

	it('the editor choice links to the editor and keeps only the map and scenario', async () => {
		render(DriveLobby, { props: props() });
		await fireEvent.click(screen.getByTestId('mode-editor'));
		expect(screen.getByRole('link', { name: 'open editor' })).toHaveAttribute('href', '/editor');
		expect(screen.queryByRole('button', { name: 'start driving' })).toBeNull();
		const main = within(screen.getByRole('main'));
		expect(main.getByRole('button', { name: /^map/i })).toBeInTheDocument();
		expect(main.queryByRole('button', { name: /^vehicle/i })).toBeNull();
		expect(within(screen.getByRole('navigation')).queryByRole('button', { name: /plan v2x zones/i })).toBeNull();
	});

	it('shows every current choice as a chip, and a chip opens its panel', async () => {
		const p = props();
		const { rerender } = render(DriveLobby, { props: p });
		for (const name of [/^map richmond$/i, /^vehicle lincoln mkz$/i, /^input keyboard$/i, /^voices local$/i, /^scenario no scenario$/i]) {
			expect(chip(name)).toBeInTheDocument();
		}
		await fireEvent.click(chip(/^vehicle/i));
		await fireEvent.click(screen.getByRole('button', { name: 'Next vehicle' }));
		expect(p.onSelectVehicle).toHaveBeenCalledWith('vehicle.bh.crossbike');
		await rerender({ selectedVehicle: 'vehicle.bh.crossbike' });
		expect(within(screen.getByRole('region', { name: 'Settings' })).getByText('Bh Crossbike (bike)')).toBeInTheDocument();
		await fireEvent.click(chip(/^vehicle/i));
		expect(screen.queryByRole('region', { name: 'Settings' })).toBeNull();
	});

	it('VOICES: local keeps the slot arrows off, and the arrows skip slots in use', async () => {
		const p = props();
		const { rerender } = render(DriveLobby, { props: p });
		await fireEvent.click(chip(/^voices/i));
		expect(screen.getByRole('button', { name: 'Next slot' })).toBeDisabled();
		await fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
		expect(p.onVoicesEnabled).toHaveBeenCalledWith(true);
		await rerender({ voicesEnabled: true });
		await fireEvent.click(screen.getByRole('button', { name: 'Next slot' }));
		expect(p.onVoicesSlot).toHaveBeenLastCalledWith('PATH-BG-3');
		await fireEvent.click(screen.getByRole('button', { name: 'Previous slot' }));
		expect(p.onVoicesSlot).toHaveBeenLastCalledWith('PATH-BG-3');
		await rerender({ voicesBlocked: true });
		expect(screen.getByTestId('voices-hint')).toHaveClass('warn');
	});

	it('map: the other map asks for a switch, nothing while one is under way', async () => {
		const p = props();
		const { rerender } = render(DriveLobby, { props: p });
		await fireEvent.click(chip(/^map/i));
		await fireEvent.click(screen.getByRole('button', { name: 'San Ramon' }));
		expect(p.onMapSwitch).toHaveBeenCalledWith('san_ramon');
		await rerender({ mapBusy: true });
		expect(screen.getByRole('button', { name: 'San Ramon' })).toBeDisabled();
	});

	it('scenario: the arrows choose one; delete and clear go to the page', async () => {
		const p = props();
		const { rerender } = render(DriveLobby, { props: p });
		await fireEvent.click(chip(/^scenario/i));
		await fireEvent.click(screen.getByRole('button', { name: 'Next scenario' }));
		expect(p.onSelectScenario).toHaveBeenCalledWith('hello.json');
		await rerender({ selectedScenario: 'hello.json' });
		await fireEvent.click(screen.getByRole('button', { name: 'Delete scenario' }));
		expect(p.onDeleteScenario).toHaveBeenCalledWith('hello.json');
		await rerender({ selectedScenario: '', numZones: 2 });
		await fireEvent.click(screen.getByRole('button', { name: 'Clear zones' }));
		expect(p.onClearZones).toHaveBeenCalledTimes(1);
	});

	it('input: the wheel can be picked, and calibrated once connected', async () => {
		const p = props();
		const { rerender } = render(DriveLobby, { props: p });
		await fireEvent.click(chip(/^input/i));
		await fireEvent.click(screen.getByRole('button', { name: 'Wheel (not connected)' }));
		expect(p.onInputMode).toHaveBeenCalledWith('wheel');
		expect(screen.queryByRole('button', { name: 'Calibrate' })).toBeNull();
		await rerender({ inputMode: 'wheel', gamepad: true });
		await fireEvent.click(screen.getByRole('button', { name: 'Calibrate' }));
		expect(p.onCalibrate).toHaveBeenCalledTimes(1);
	});

	it('the Keys tab lists every drive shortcut', async () => {
		render(DriveLobby, { props: props() });
		await fireEvent.click(tab(/^keys$/i));
		const panel = within(screen.getByRole('region', { name: 'Settings' }));
		for (const [, what] of DRIVE_KEYS) expect(panel.getByText(what)).toBeInTheDocument();
	});

	it('V2X zones and OpenSCENARIO are always in the bar, with the zone count', async () => {
		const p = props({ numZones: 2 });
		render(DriveLobby, { props: p });
		await fireEvent.click(tab(/plan v2x zones/i));
		await fireEvent.click(tab(/openscenario/i));
		expect(p.onPlanZones).toHaveBeenCalledTimes(1);
		expect(p.onOpenXosc).toHaveBeenCalledTimes(1);
		expect(tab(/plan v2x zones/i)).toHaveTextContent('2');
	});

	it('says where the car starts when coming from the editor, and can forget it', async () => {
		const p = props({ pendingSpawn: { x: 12.3, y: -4.6 } });
		render(DriveLobby, { props: p });
		expect(screen.getByTestId('pending-spawn')).toHaveTextContent('(12, -5)');
		await fireEvent.click(screen.getByRole('button', { name: 'forget' }));
		expect(p.onForgetSpawn).toHaveBeenCalledTimes(1);
	});
});

describe('start screens', () => {
	it('the loading screen names what is loading', () => {
		render(LoadingScreen, { props: { label: 'Scene' } });
		expect(screen.getByRole('status')).toHaveTextContent('Scene');
	});

	it('the key hints fade out when told to', async () => {
		const { rerender } = render(KeyHints, { props: { visible: true } });
		expect(screen.getByTestId('key-hints')).not.toHaveClass('gone');
		expect(screen.getByTestId('key-hints')).toHaveTextContent('Drive');
		await rerender({ visible: false });
		expect(screen.getByTestId('key-hints')).toHaveClass('gone');
	});
});
