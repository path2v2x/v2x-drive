"""A slow link gets fewer but current camera frames, not a growing backlog."""

import asyncio

import pytest

from digital_twin_bridge.drive_server import stream_session_frames


class Session:
    is_active = True

    def __init__(self):
        self.n = 0

    def get_latest_frame(self):
        self.n += 1
        return b"frame-%d" % self.n       # the camera always has a newer frame


class Browser:
    """Records the frames; pongs come back only when the test says so."""

    def __init__(self, answers=False):
        self.sent, self.pings, self.answers = [], [], answers

    async def send(self, data):
        self.sent.append(data)

    async def ping(self):
        waiter = asyncio.get_running_loop().create_future()
        if self.answers:
            waiter.set_result(0.01)
        self.pings.append(waiter)
        return waiter

    def answer(self):
        for waiter in self.pings:
            if not waiter.done():
                waiter.set_result(0.01)


async def start(browser, session):
    stop = asyncio.Event()
    task = asyncio.create_task(stream_session_frames(browser, session, stop, interval=0.001))
    return stop, task


async def finish(stop, task):
    stop.set()
    await asyncio.wait_for(task, 2.0)


@pytest.mark.unit
class TestFramePacing:
    async def test_without_answers_at_most_two_frames_are_on_their_way(self):
        browser = Browser()
        stop, task = await start(browser, Session())
        await asyncio.sleep(0.2)
        try:
            assert browser.sent == [b"frame-1", b"frame-2"]
            assert len(browser.pings) == 2
        finally:
            await finish(stop, task)

    async def test_frames_go_on_when_the_browser_answers_and_the_newest_is_sent(self):
        browser, session = Browser(), Session()
        stop, task = await start(browser, session)
        await asyncio.sleep(0.05)
        session.n = 40                    # meanwhile the camera made more frames
        browser.answer()
        await asyncio.sleep(0.05)
        try:
            assert browser.sent == [b"frame-1", b"frame-2", b"frame-41", b"frame-42"]
        finally:
            await finish(stop, task)

    async def test_a_fast_browser_gets_every_frame(self):
        browser = Browser(answers=True)
        stop, task = await start(browser, Session())
        await asyncio.sleep(0.2)
        try:
            assert len(browser.sent) > 20
        finally:
            await finish(stop, task)

    async def test_the_same_frame_is_not_sent_twice(self):
        class Still(Session):
            def get_latest_frame(self):
                return b"one"

        browser = Browser(answers=True)
        stop, task = await start(browser, Still())
        await asyncio.sleep(0.1)
        try:
            assert browser.sent == [b"one"]
        finally:
            await finish(stop, task)

    async def test_nothing_is_sent_without_a_session(self):
        class Idle(Session):
            is_active = False

        browser = Browser(answers=True)
        stop, task = await start(browser, Idle())
        await asyncio.sleep(0.15)
        try:
            assert browser.sent == []
        finally:
            await finish(stop, task)

    async def test_stop_ends_the_stream_while_waiting_for_an_answer(self):
        browser = Browser()
        stop, task = await start(browser, Session())
        await asyncio.sleep(0.05)
        stop.set()
        await asyncio.wait_for(task, 1.0)
        assert task.done()

    async def test_a_closed_socket_ends_the_stream(self):
        class Closed(Browser):
            async def send(self, data):
                raise ConnectionError("closed")

        stop = asyncio.Event()
        await asyncio.wait_for(stream_session_frames(Closed(), Session(), stop, interval=0.001), 1.0)
