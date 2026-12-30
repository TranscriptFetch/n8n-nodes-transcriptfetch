// Keeps api-coverage.json honest: every operation it covers is called through the
// node with every covered field set, and exactly those fields must be sent.
const test = require('node:test');
const assert = require('node:assert');

const coverage = require('../api-coverage.json');
const { TranscriptFetchApi } = require('../dist/credentials/TranscriptFetchApi.credentials.js');
const { run, trigger } = require('./fake-n8n');

const everyOutput = { markdown: true, chunks: true };
const channelJob = { resource: 'channelJob' };
const monitorReply = (request) => ({
	statusCode: request.method === 'POST' ? 201 : 200,
	body: { data: { id: 'mon_1', webhook_secret: 'whsec_1' } },
});
const monitorSettings = {
	channel: '@lexfridman',
	tab: 'shorts',
	monitorOptions: { name: 'Uploads', ...everyOutput },
};

/** For each covered operation: make the calls and hand back the request that is it. */
const calls = {
	'POST /api/v2/transcripts/video': async () =>
		(
			await run({
				operation: 'getVideo',
				video: 'dQw4w9WgXcQ',
				videoOptions: {
					mode: 'captions',
					language: 'es',
					wordTimestamps: true,
					callbackUrl: 'https://example.com/hook',
					...everyOutput,
				},
			})
		).sent[0],
	'POST /api/v2/transcripts/batch': async () =>
		(
			await run({
				operation: 'batch',
				videoIds: 'dQw4w9WgXcQ',
				batchOptions: { mode: 'captions', language: 'es', ...everyOutput },
			})
		).sent[0],
	'POST /api/v2/transcripts/channel': async () =>
		(
			await run({
				operation: 'channel',
				channel: '@lexfridman',
				channelOptions: { cursor: 'c', sinceVideoId: 'v', tab: 'shorts', sort: 'popular', query: 'ai' },
			})
		).sent[0],
	'POST /api/v2/transcripts/playlist': async () =>
		(await run({ operation: 'playlist', playlist: 'PL1', playlistOptions: { cursor: 'c' } })).sent[0],
	'POST /api/v2/transcripts/search': async () =>
		(
			await run({
				operation: 'search',
				query: 'transformers',
				searchOptions: {
					cursor: 'c',
					type: 'channel',
					uploadDate: 'week',
					duration: 'long',
					sort: 'views',
					captionsOnly: true,
					includeTranscripts: true,
				},
			})
		).sent[0],
	'GET /api/v2/transcripts/jobs/{jobId}': async () =>
		(
			await run({ operation: 'getVideo', video: 'dQw4w9WgXcQ' }, (request) =>
				request.method === 'POST' ? { status: 'processing', job_id: 'asr_1' } : { status: 'completed' },
			)
		).sent[1],
	'POST /api/v2/jobs/channel': async () =>
		(
			await run({
				...channelJob,
				operation: 'create',
				channel: '@3blue1brown',
				channelJobOptions: {
					tab: 'shorts',
					sort: 'oldest',
					sinceVideoId: 'v',
					maxVideos: 5,
					webhookUrl: 'https://example.com/hook',
					language: 'es',
				},
			})
		).sent[0],
	'GET /api/v2/jobs/channel': async () => (await run({ ...channelJob, operation: 'list' })).sent[0],
	'GET /api/v2/jobs/channel/{channelJobId}': async () =>
		(
			await run({
				...channelJob,
				operation: 'get',
				channelJobId: 'cjob_1',
				channelJobGetOptions: { cursor: '25', resultsPerPage: 10 },
			})
		).sent[0],
	'DELETE /api/v2/jobs/channel/{channelJobId}': async () =>
		(await run({ ...channelJob, operation: 'cancel', channelJobId: 'cjob_1' })).sent[0],
	'POST /api/v2/monitors': async () => {
		const node = trigger(monitorSettings, monitorReply);
		await node.call('create');
		return node.sent[0];
	},
	'GET /api/v2/monitors/{monitorId}': async () => {
		const node = trigger(monitorSettings, monitorReply, { monitorId: 'mon_1' });
		await node.call('checkExists');
		return node.sent[0];
	},
	'DELETE /api/v2/monitors/{monitorId}': async () => {
		const node = trigger(monitorSettings, monitorReply, { monitorId: 'mon_1' });
		await node.call('delete');
		return node.sent[0];
	},
	// The call n8n makes to test a saved API key.
	'GET /api/v2/me': async () => ({ method: 'GET', ...new TranscriptFetchApi().test.request }),
};

test('every covered operation has a call here', () => {
	assert.deepStrictEqual(Object.keys(calls).sort(), Object.keys(coverage.covers).sort());
});

for (const [operation, fields] of Object.entries(coverage.covers)) {
	test(`${operation} sends exactly the covered fields`, async () => {
		const request = await calls[operation]();
		const [method, path] = operation.split(' ');
		assert.strictEqual(request.method ?? 'GET', method);
		assert.match(request.url, new RegExp(`^${path.replace(/\{\w+\}/g, '[^/]+')}$`));
		const sent = [...Object.keys(request.body ?? {}), ...Object.keys(request.qs ?? {})];
		assert.deepStrictEqual(sent.sort(), [...fields].sort());
	});
}
