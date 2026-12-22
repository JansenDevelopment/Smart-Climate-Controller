"""'Opwarmen': one call heats the house with every heater, also while nobody is home."""

import copy

import pytest
import test_device_modes as tdm
from test_device_modes import _hvac, _make


@pytest.fixture(autouse=True)
def _room():
    saved = copy.deepcopy((tdm.AIRCO_STATE, tdm.CV_STATE))
    yield
    tdm.AIRCO_STATE.clear(), tdm.AIRCO_STATE.update(saved[0])
    tdm.CV_STATE.clear(), tdm.CV_STATE.update(saved[1])


def _room_at(temp):
    tdm.AIRCO_STATE["attributes"]["current_temperature"] = temp
    tdm.CV_STATE["attributes"]["current_temperature"] = temp


async def test_warm_up_heats_with_both_while_away_and_the_regeling_off():
    _room_at(11)
    entity, hass, _ = _make({"support_enabled": False})
    entity._hvac_mode = "off"
    entity._presence = "away"
    entity._device_modes["climate.cv"] = {"mode": "off", "until": None, "source": "user"}
    await entity.async_warm_up(temperature=21)
    assert entity._hvac_mode == "auto"
    assert entity._device_modes == {}
    assert ("climate.airco", "heat") in _hvac(hass)
    assert ("climate.cv", "heat") in _hvac(hass)
    attrs = entity.extra_state_attributes
    assert attrs["warm_up"] is True
    assert attrs["override_temperature"] == 21
    assert attrs["support_boost_until"]


async def test_warm_up_uses_the_home_temperature_by_default():
    entity, _, _ = _make()
    await entity.async_warm_up()
    assert entity._override_temperature == 21


async def test_leaving_does_not_end_warm_up():
    entity, _, _ = _make()
    await entity.async_warm_up(temperature=21)
    entity._transition_to_away()
    assert entity._presence == "away"
    assert entity.extra_state_attributes["warm_up"] is True


async def test_leaving_still_ends_a_plain_override():
    entity, _, _ = _make()
    await entity.async_set_override_infinity(21)
    entity._transition_to_away()
    assert entity._mode == "auto"


async def test_the_cv_leaves_at_the_target_and_the_temperature_holds():
    _room_at(11)
    entity, _, _ = _make()
    entity._presence = "away"
    await entity.async_warm_up(temperature=21)
    _room_at(21.2)
    await entity._apply_control()
    attrs = entity.extra_state_attributes
    assert attrs["support_boost_until"] is None
    assert attrs["warm_up"] is True
    assert attrs["override_temperature"] == 21


async def test_coming_home_keeps_the_temperature_until_the_next_block():
    entity, _, clock = _make()
    entity._schedule = {"mode": "daily", "daily": [{"time": "07:00", "temp": 21}, {"time": "22:30", "temp": 15}]}
    entity._presence = "away"
    await entity.async_warm_up(temperature=21)
    entity._warm_up_came_home()
    assert entity._mode == "override_next_node"
    assert entity._override_temperature == 21
    assert entity._next_node_datetime > clock["now"]
    assert entity.extra_state_attributes["warm_up"] is False


async def test_stopping_goes_back_to_the_schedule():
    entity, _, _ = _make()
    await entity.async_warm_up(temperature=21)
    await entity.async_warm_up(enabled=False)
    attrs = entity.extra_state_attributes
    assert entity._mode == "auto"
    assert attrs["warm_up"] is False
    assert attrs["support_boost_until"] is None


async def test_warm_up_survives_a_restart():
    entity, _, _ = _make()
    await entity.async_warm_up(temperature=20)
    record = entity._override_record()
    other, _, _ = _make()
    other._restore_override(record)
    assert other._warm_up_active()
    assert other._override_temperature == 20


async def test_back_to_the_schedule_also_sends_the_cv_home():
    entity, _, _ = _make()
    await entity.async_warm_up(temperature=21)
    await entity.async_clear_override()
    assert entity.extra_state_attributes["support_boost_until"] is None
