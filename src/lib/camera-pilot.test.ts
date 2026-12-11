import { describe, expect, it } from 'vitest';
import { cameraAddress, frameUrl, stallWatch, webrtcUrl } from './camera-pilot';

describe('camera pilot address', () => {
	it('accepts an HTTPS camera server and a stream name', () => {
		const address = cameraAddress(' https://kamera.safargold.com/ ', 'timbangan');
		expect(address).toEqual({ base: 'https://kamera.safargold.com', name: 'timbangan' });
		expect(webrtcUrl(address!)).toBe('https://kamera.safargold.com/api/webrtc?src=timbangan');
		expect(frameUrl(address!)).toBe('https://kamera.safargold.com/api/frame.jpeg?src=timbangan');
	});

	it('accepts plain HTTP only on this computer', () => {
		expect(cameraAddress('http://localhost:1984', 'uji')?.base).toBe('http://localhost:1984');
		expect(cameraAddress('http://127.0.0.1:1984', 'uji')).not.toBeNull();
		expect(cameraAddress('http://192.168.1.20:1984', 'uji')).toBeNull();
		expect(cameraAddress('http://kamera.safargold.com', 'uji')).toBeNull();
	});

	it('refuses credentials, queries, other schemes and odd stream names', () => {
		expect(cameraAddress('https://user:pass@kamera.safargold.com', 'uji')).toBeNull();
		expect(cameraAddress('https://kamera.safargold.com?x=1', 'uji')).toBeNull();
		expect(cameraAddress('rtsp://192.168.1.20/stream', 'uji')).toBeNull();
		expect(cameraAddress('bukan alamat', 'uji')).toBeNull();
		for (const name of ['', 'timbangan air', 'a&src=b', 'x'.repeat(41)]) expect(cameraAddress('https://kamera.safargold.com', name)).toBeNull();
	});
});

describe('camera token', () => {
	it('adds the reservation token to both camera addresses', () => {
		const address = { ...cameraAddress('https://kamera.safargold.com', 'timbangan')!, token: 'abc.d+e' };
		expect(webrtcUrl(address)).toBe('https://kamera.safargold.com/api/webrtc?src=timbangan&t=abc.d%2Be');
		expect(frameUrl(address)).toBe('https://kamera.safargold.com/api/frame.jpeg?src=timbangan&t=abc.d%2Be');
	});
});

describe('stall watch', () => {
	it('reports a stall after three seconds without a new frame and recovers when frames move again', () => {
		const stalled = stallWatch(3);
		expect([10, 20, 20, 20].map(stalled)).toEqual([false, false, false, false]);
		expect(stalled(20)).toBe(true);
		expect(stalled(21)).toBe(false);
	});

	it('gives the first picture 10 seconds, then counts a connection that never shows a frame as stalled', () => {
		const stalled = stallWatch(3, 10);
		expect(Array.from({ length: 10 }, () => stalled(0))).toEqual([...Array(9).fill(false), false]);
		expect(stalled(0)).toBe(true);
	});
});
