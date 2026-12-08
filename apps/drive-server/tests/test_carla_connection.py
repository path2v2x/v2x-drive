"""Tests for CARLA connection startup behavior."""

import pytest

from digital_twin_bridge.config import Config
from digital_twin_bridge.carla_connection import CarlaConnection
import digital_twin_bridge.carla_connection as carla_connection_module
from tests.conftest import MockClient, MockMap, MockWorld


@pytest.mark.unit
class TestCarlaConnectionMapSelection:
    def test_connect_loads_configured_map_when_available(self, monkeypatch):
        world = MockWorld()
        world._map = MockMap("Richmond_Field_Station_Richmond_CA")
        client = MockClient(world)
        client.available_maps = [
            "Richmond_Field_Station_Richmond_CA",
            "/Game/Carla/Maps/San_Ramon_P1_Roads",
        ]
        monkeypatch.setattr(
            carla_connection_module.carla,
            "Client",
            lambda host, port: client,
        )

        conn = CarlaConnection(Config(CARLA_MAP="San_Ramon"))
        conn.connect()

        assert client.loaded_maps == ["/Game/Carla/Maps/San_Ramon_P1_Roads"]
        assert conn.carla_map.name == "/Game/Carla/Maps/San_Ramon_P1_Roads"
        assert conn.world.get_settings().synchronous_mode is True

        conn.disconnect()

    def test_connect_keeps_current_map_when_requested_map_unavailable(self, monkeypatch):
        world = MockWorld()
        world._map = MockMap("Richmond_Field_Station_Richmond_CA")
        client = MockClient(world)
        client.available_maps = ["Richmond_Field_Station_Richmond_CA"]
        monkeypatch.setattr(
            carla_connection_module.carla,
            "Client",
            lambda host, port: client,
        )

        conn = CarlaConnection(Config(CARLA_MAP="San_Ramon"))
        conn.connect()

        assert client.loaded_maps == []
        assert conn.carla_map.name == "Richmond_Field_Station_Richmond_CA"
        assert conn.world.get_settings().synchronous_mode is True

        conn.disconnect()

    def test_switch_drive_map_accepts_only_public_map_choices(self, monkeypatch):
        world = MockWorld()
        world._map = MockMap("Richmond_Field_Station_Richmond_CA")
        client = MockClient(world)
        client.available_maps = [
            "/Game/Carla/Maps/Richmond_Field_Station_Richmond_CA",
            "/Game/Carla/Maps/San_Ramon_P1_Roads",
        ]
        monkeypatch.setattr(
            carla_connection_module.carla,
            "Client",
            lambda host, port: client,
        )

        conn = CarlaConnection(Config(CARLA_MAP="Richmond_Field_Station_Richmond_CA"))
        conn.connect()

        result = conn.switch_drive_map("san_ramon")

        assert result["changed"] is True
        assert result["current_map"] == "san_ramon"
        assert client.loaded_maps[-1] == "/Game/Carla/Maps/San_Ramon_P1_Roads"
        assert conn.world.get_settings().synchronous_mode is True
        with pytest.raises(ValueError, match="Unsupported drive map"):
            conn.switch_drive_map("Town10HD")

        conn.disconnect()


RICHMOND = "/Game/Carla/Maps/Richmond_Field_Station_Richmond_CA"
SAN_RAMON = "/Game/Carla/Maps/San_Ramon_P1_Roads"


class _SlowMapClient(MockClient):
    """A client that keeps handing out its cached map for a few reads after a load, like CARLA's."""

    def __init__(self, world, stale_reads):
        super().__init__(world)
        self.available_maps = [RICHMOND, SAN_RAMON]
        self.stale_reads = stale_reads

    def load_world(self, map_name):
        old = self._world.get_map()
        world = super().load_world(map_name)
        new, left = world._map, [self.stale_reads]

        def get_map():
            if left[0] > 0:
                left[0] -= 1
                return old
            return new

        world.get_map = get_map
        return world


def _world_with(name):
    world = MockWorld()
    world._map = MockMap(name)
    return world


@pytest.mark.unit
class TestMapAfterLoad:
    @pytest.mark.parametrize("stale_reads", [0, 1, 3])
    def test_switch_waits_for_the_new_map(self, monkeypatch, stale_reads):
        client = _SlowMapClient(_world_with(RICHMOND), stale_reads)
        monkeypatch.setattr(carla_connection_module.carla, "Client", lambda host, port: client)
        conn = CarlaConnection(Config(CARLA_MAP="richmond"))
        conn.connect()

        result = conn.switch_drive_map("san_ramon")

        assert result["changed"] is True
        assert result["current_map"] == "san_ramon"
        assert conn.carla_map.name == SAN_RAMON
        conn.disconnect()

    def test_startup_load_waits_for_the_new_map(self, monkeypatch):
        client = _SlowMapClient(_world_with(SAN_RAMON), 2)
        monkeypatch.setattr(carla_connection_module.carla, "Client", lambda host, port: client)
        conn = CarlaConnection(Config(CARLA_MAP="richmond"))
        conn.connect()

        assert client.loaded_maps == [RICHMOND]
        assert conn.carla_map.name == RICHMOND
        conn.disconnect()

    @pytest.mark.parametrize("really_loaded,current", [(SAN_RAMON, "san_ramon"), (RICHMOND, "richmond")])
    def test_a_new_client_decides_when_the_map_stays_stale(self, monkeypatch, really_loaded, current):
        monkeypatch.setattr(carla_connection_module, "MAP_REFRESH_TIMEOUT_S", 0.2)
        clients = [_SlowMapClient(_world_with(RICHMOND), 10 ** 6), MockClient(_world_with(really_loaded))]
        monkeypatch.setattr(carla_connection_module.carla, "Client", lambda host, port: clients.pop(0))
        conn = CarlaConnection(Config(CARLA_MAP="richmond"))
        conn.connect()

        result = conn.switch_drive_map("san_ramon")

        assert result["current_map"] == current
        assert conn.carla_map.name == really_loaded
        conn.disconnect()
