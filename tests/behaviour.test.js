const test = require('node:test');
const assert = require('node:assert');

const { run, trigger } = require('./fake-n8n');

const job = (status, extra = {}) => ({
	ok: true,
	data: { kind: 'channel_job', id: 'cjob_1', status, poll_url: '/api/v2/jobs/channel/cjob_1', ...extra },
});

test('the old operations send what 0.5 sent when no new option is set', async () => {
	const body = async (values) => (await run(values)).sent[0].body;
	assert.deepStrictEqual(await body({ operation: 'getVideo', video: 'x' }), { video: 'x' });
	assert.deepStrictEqual(await body({ operation: 'batch', videoIds: 'a, b' }), { video_ids: ['a', 'b'] });
	assert.deepStrictEqual(await body({ operation: 'channel', channel: '@a' }), { channel: '@a', limit: 50 });
	assert.deepStrictEqual(await body({ operation: 'playlist', playlist: 'PL' }), { playlist: 'PL', limit: 50 });
	assert.deepStrictEqual(await body({ operation: 'search', query: 'q' }), {
		query: 'q',
		platform: 'youtube',
		limit: 50,
	});
});

test('search with transcripts lowers the limit to 10 and builds the object', async () => {
	const plain = await run({ operation: 'search', query: 'q', searchOptions: { includeTranscripts: true } });
	assert.strictEqual(plain.sent[0].body.transcripts, true);
	assert.strictEqual(plain.sent[0].body.limit, 10);
	const shaped = await run({
		operation: 'search',
		query: 'q',
		limit: 3,
		searchOptions: {
			includeTranscripts: true,
			transcriptMode: 'auto',
			timestamps: false,
			chunks: true,
			chunkMaxTokens: 300,
		},
	});
	assert.strictEqual(shaped.sent[0].body.limit, 3);
	assert.deepStrictEqual(shaped.sent[0].body.transcripts, {
		mode: 'auto',
		timestamps: false,
		chunks: { max_tokens: 300 },
	});
});

test('Start returns at once by default, with a full poll URL', async () => {
	const { sent, json } = await run({ resource: 'channelJob', operation: 'create', channel: '@a' }, () =>
		job('queued', { webhook_secret: 'whsec_1' }),
	);
	assert.strictEqual(sent.length, 1);
	assert.deepStrictEqual(sent[0].body, { channel: '@a' });
	assert.strictEqual(json.data.poll_url, 'https://transcriptfetch.com/api/v2/jobs/channel/cjob_1');
});

test('Start waits, reads every page and keeps the webhook secret', async () => {
	const answers = [
		job('queued', { webhook_secret: 'whsec_1' }),
		job('completed'),
		job('completed', { results: [{ video_id: 'a' }], next_cursor: '1' }),
		job('completed', { results: [{ video_id: 'b' }], next_cursor: null }),
	];
	const { sent, json } = await run(
		{
			resource: 'channelJob',
			operation: 'create',
			channel: '@a',
			channelJobOptions: { waitForCompletion: true, returnAllResults: true },
		},
		(request, n) => answers[n],
	);
	assert.deepStrictEqual(
		sent.map((r) => r.qs),
		[undefined, { limit: 1 }, { limit: 50 }, { limit: 50, cursor: '1' }],
	);
	assert.deepStrictEqual(json.data.results, [{ video_id: 'a' }, { video_id: 'b' }]);
	assert.strictEqual(json.data.next_cursor, null);
	assert.strictEqual(json.data.webhook_secret, 'whsec_1');
});

test('a wait that runs out returns the unfinished job', async () => {
	const { sent, json } = await run(
		{
			resource: 'channelJob',
			operation: 'get',
			channelJobId: 'cjob_1',
			channelJobGetOptions: { waitForCompletion: true, maxWaitMinutes: 0 },
		},
		() => job('running'),
	);
	assert.strictEqual(sent.length, 1);
	assert.strictEqual(json.data.status, 'running');
});

test('a job that was started is named when reading it fails', async () => {
	const { json } = await run(
		{
			resource: 'channelJob',
			operation: 'create',
			channel: '@a',
			channelJobOptions: { returnAllResults: true },
		},
		(request) => {
			if (request.method === 'POST') return job('queued');
			throw { message: 'boom', httpCode: '503' };
		},
		{ continueOnFail: true },
	);
	assert.match(json.error, /cjob_1 was started/);
});

test('a read that fails after Start fails the node and names the job', async () => {
	const step = { resource: 'channelJob', operation: 'create', channel: '@a' };
	const reply = (request) => {
		if (request.method === 'POST') return job('queued');
		throw { message: 'boom', httpCode: '503' };
	};
	for (const channelJobOptions of [{ returnAllResults: true }, { waitForCompletion: true, maxWaitMinutes: 0 }]) {
		await assert.rejects(
			run({ ...step, channelJobOptions }, reply),
			/^NodeOperationError: Channel job cjob_1 was started, but reading it failed: .+\. Read it with Get instead of starting another\.$/,
		);
	}
});

test('an empty job ID never reaches the API', async () => {
	await assert.rejects(run({ resource: 'channelJob', operation: 'cancel', channelJobId: ' ' }), /Job ID is empty/);
});

test('an API error fails the node', async () => {
	await assert.rejects(
		run({ resource: 'channelJob', operation: 'create', channel: '@a' }, () => {
			throw { message: 'A job is already running', httpCode: '409' };
		}),
	);
});

test('a monitor made before 0.6 is kept, and asking for chunks replaces it', async () => {
	const monitor = {
		webhook_url: 'https://n8n.example.com/webhook/abc',
		target: '@a',
		interval_minutes: 1440,
		transcripts: true,
		platform: 'youtube',
		options: { tab: 'videos' },
		name: 'n8n: an older name',
	};
	const reply = () => ({ statusCode: 200, body: { data: monitor } });
	const same = trigger({ channel: '@a' }, reply, { monitorId: 'mon_1' });
	assert.strictEqual(await same.call('checkExists'), true);
	const changed = trigger({ channel: '@a', monitorOptions: { chunks: true } }, reply, { monitorId: 'mon_1' });
	assert.strictEqual(await changed.call('checkExists'), false);
	assert.strictEqual(changed.sent[1].method, 'DELETE');
});

test('the trigger sends its YouTube tab for a YouTube channel only', async () => {
	const reply = () => ({ statusCode: 201, body: { ok: true, data: { id: 'mon_1', webhook_secret: 's' } } });
	for (const [channel, tab] of [
		['https://www.youtube.com/@a', 'shorts'],
		['@a', 'shorts'],
		['https://www.tiktok.com/@a', undefined],
		['https://www.instagram.com/a/', undefined],
	]) {
		const node = trigger({ channel, tab: 'shorts' }, reply);
		await node.call('create');
		assert.equal(node.sent[0].body.tab, tab, channel);
	}
});

test('waiting for a job that fails with nothing fetched fails the node; one with some transcripts is returned', async () => {
	const failed = (completed) => (request) =>
		request.method === 'POST'
			? job('queued')
			: { ok: true, data: { ...job('failed').data, completed, error: { code: 'not_found', message: 'The channel does not exist.' } } };
	const step = { resource: 'channelJob', operation: 'create', channel: '@a', channelJobOptions: { waitForCompletion: true } };
	await assert.rejects(run(step, failed(0)), /^NodeOperationError: Channel job cjob_1 failed: The channel does not exist\.$/);
	const { json } = await run(step, failed(3));
	assert.equal(json.data.status, 'failed');
	const get = {
		resource: 'channelJob',
		operation: 'get',
		channelJobId: 'cjob_1',
		channelJobGetOptions: { waitForCompletion: true, returnAllResults: true },
	};
	await assert.rejects(run(get, failed(0)), /^NodeOperationError: Channel job cjob_1 failed: The channel does not exist\.$/);
});
