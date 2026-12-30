import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError, sleep } from 'n8n-workflow';

import { BASE_URL, request } from './request';
import { transcriptOptionProperties, transcriptsField } from './transcriptOptions';

/** A channel job runs for minutes, and reading it is free. */
const POLL_INTERVAL_MS = 10_000;
/** Failed reads in a row before the wait gives up. */
const MAX_FAILED_POLLS = 3;
const FINISHED = ['completed', 'failed', 'cancelled'];

const show = (...operation: string[]) => ({ show: { resource: ['channelJob'], operation } });

/** Waiting and paging, offered by both Start and Get. */
const readFields: INodeProperties[] = [
	{
		displayName: 'Max Wait (Minutes)',
		name: 'maxWaitMinutes',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 1440 },
		default: 10,
		description:
			'How long to wait for the job before returning it unfinished. The job keeps running, and Get reads it later.',
		displayOptions: { show: { waitForCompletion: [true] } },
	},
	{
		displayName: 'Results per Page',
		name: 'resultsPerPage',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 50 },
		default: 25,
		description: 'How many results one page of the job holds',
	},
	{
		displayName: 'Return All Results',
		name: 'returnAllResults',
		type: 'boolean',
		default: false,
		description: 'Whether to read every page of results into the one item, instead of a single page',
	},
	{
		displayName: 'Wait for Completion',
		name: 'waitForCompletion',
		type: 'boolean',
		default: false,
		description: 'Whether to wait inside this node until the job is completed, failed or cancelled',
	},
];

export const channelJobProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['channelJob'] } },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				action: 'Cancel a channel transcript job',
				description: 'Stop a queued or running job; nothing more is charged',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a channel transcript job and its results',
				description: 'Read a job\'s progress and its transcripts',
			},
			{
				name: 'List',
				value: 'list',
				action: 'List channel transcript jobs',
				description: 'List the 20 most recent jobs, without their results',
			},
			{
				name: 'Start',
				value: 'create',
				action: 'Start a channel transcript job',
				description: 'Fetch the transcripts of a whole channel or profile as one background job (beta)',
			},
		],
		default: 'create',
	},
	{
		displayName: 'Channel',
		name: 'channel',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. @3blue1brown',
		description:
			'YouTube channel @handle, UC… ID or channel URL, or a TikTok or Instagram profile URL',
		displayOptions: show('create'),
	},
	{
		displayName: 'Job ID',
		name: 'channelJobId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. cjob_m3k1x9qz4vb2p7',
		description: 'The job ID that Start returned',
		displayOptions: show('get', 'cancel'),
	},
	{
		displayName: 'Options',
		name: 'channelJobOptions',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: show('create'),
		options: [
			...readFields,
			...transcriptOptionProperties(),
			{
				displayName: 'Max Videos',
				name: 'maxVideos',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 100,
				description:
					'The most videos to fetch. Without this option the job takes up to your plan\'s limit: 1,000 on Free, Basic and Pro, 25,000 on Mega and Scale.',
			},
			{
				displayName: 'Since Video ID',
				name: 'sinceVideoId',
				type: 'string',
				default: '',
				description: 'Stop at this video, so only newer ones are fetched. Newest-first jobs only.',
			},
			{
				displayName: 'Sort',
				name: 'sort',
				type: 'options',
				options: [
					{ name: 'Most Popular', value: 'popular' },
					{ name: 'Newest', value: 'newest' },
					{ name: 'Oldest', value: 'oldest' },
				],
				default: 'newest',
				description: 'YouTube only',
			},
			{
				displayName: 'Tab',
				name: 'tab',
				type: 'options',
				options: [
					{ name: 'Live', value: 'live' },
					{ name: 'Shorts', value: 'shorts' },
					{ name: 'Videos', value: 'videos' },
				],
				default: 'videos',
				description: 'YouTube only',
			},
			{
				displayName: 'Webhook URL',
				name: 'webhookUrl',
				type: 'string',
				default: '',
				placeholder: 'e.g. https://example.com/hooks/transcriptfetch',
				description: 'HTTPS URL told when the job starts, completes or fails',
			},
		],
	},
	{
		displayName: 'Options',
		name: 'channelJobGetOptions',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: show('get'),
		options: [
			{
				displayName: 'Cursor',
				name: 'cursor',
				type: 'string',
				default: '',
				description:
					'The next_cursor of the previous page of results. Leave empty for the first page.',
			},
			...readFields,
		],
	},
];

const trimmed = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export async function runChannelJobOperation(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject> {
	if (operation === 'list') return request.call(this, 'GET', '/api/v2/jobs/channel');

	if (operation === 'create') {
		const opts = this.getNodeParameter('channelJobOptions', i, {}) as IDataObject;
		const body: IDataObject = { channel: this.getNodeParameter('channel', i) as string };
		if (opts.tab && opts.tab !== 'videos') body.tab = opts.tab;
		if (opts.sort && opts.sort !== 'newest') body.sort = opts.sort;
		if (trimmed(opts.sinceVideoId)) body.since_video_id = trimmed(opts.sinceVideoId);
		if (typeof opts.maxVideos === 'number') body.max_videos = opts.maxVideos;
		if (trimmed(opts.webhookUrl)) body.webhook_url = trimmed(opts.webhookUrl);
		const transcripts = transcriptsField(opts);
		if (transcripts !== true) body.transcripts = transcripts;

		const created = await request.call(this, 'POST', '/api/v2/jobs/channel', body);
		if (opts.waitForCompletion !== true && opts.returnAllResults !== true) return withJobUrl(created);

		const data = (created.data ?? {}) as IDataObject;
		let job: IDataObject;
		try {
			job = await readJob.call(this, String(data.id), opts);
		} catch (error) {
			// The job exists and may be charging: its ID must not be lost.
			throw new NodeOperationError(
				this.getNode(),
				`Channel job ${data.id} was started, but reading it failed: ${(error as Error).message}. Read it with Get instead of starting another.`,
				{ itemIndex: i },
			);
		}
		// Outside the try: a job that ended by itself needs no advice to read it again.
		failedJob.call(this, String(data.id), opts, job);
		// The webhook secret is only in the answer to Start.
		if (data.webhook_secret) (job.data as IDataObject).webhook_secret = data.webhook_secret;
		return job;
	}

	const id = trimmed(this.getNodeParameter('channelJobId', i));
	if (!id) throw new NodeOperationError(this.getNode(), 'Job ID is empty', { itemIndex: i });

	if (operation === 'cancel') {
		return withJobUrl(await request.call(this, 'DELETE', jobPath(id)));
	}
	if (operation === 'get') {
		const opts = this.getNodeParameter('channelJobGetOptions', i, {}) as IDataObject;
		const job = await readJob.call(this, id, opts);
		failedJob.call(this, id, opts, job);
		return job;
	}
	throw new NodeOperationError(this.getNode(), `Unknown operation "${operation}"`, { itemIndex: i });
}

const jobPath = (id: string) => `/api/v2/jobs/channel/${encodeURIComponent(id)}`;

/** Wait if asked, then return the job with one page of results, or all of them. */
async function readJob(this: IExecuteFunctions, id: string, opts: IDataObject): Promise<IDataObject> {
	if (opts.waitForCompletion === true) {
		await waitForJob.call(this, id, typeof opts.maxWaitMinutes === 'number' ? opts.maxWaitMinutes : 10);
	}
	const all = opts.returnAllResults === true;
	const qs: IDataObject = {};
	if (typeof opts.resultsPerPage === 'number') qs.limit = opts.resultsPerPage;
	else if (all) qs.limit = 50;
	if (trimmed(opts.cursor)) qs.cursor = trimmed(opts.cursor);

	const res = await request.call(this, 'GET', jobPath(id), undefined, qs);
	if (all && !failedWithNothing(opts, res)) {
		const data = res.data as IDataObject;
		const results = [...((data.results ?? []) as IDataObject[])];
		let cursor = data.next_cursor as string | null | undefined;
		while (cursor) {
			const page = await request.call(this, 'GET', jobPath(id), undefined, { ...qs, cursor });
			const next = page.data as IDataObject;
			results.push(...((next.results ?? []) as IDataObject[]));
			cursor = next.next_cursor as string | null | undefined;
		}
		data.results = results;
		data.next_cursor = null;
	}
	return withJobUrl(res);
}

/** Whether the step waited for a job that then failed with nothing fetched. */
function failedWithNothing(opts: IDataObject, res: IDataObject): boolean {
	const job = res.data as IDataObject | undefined;
	return opts.waitForCompletion === true && job?.status === 'failed' && !(Number(job.completed) > 0);
}

/** Such a job is an error; one with some transcripts is returned. */
function failedJob(this: IExecuteFunctions, id: string, opts: IDataObject, res: IDataObject): void {
	if (!failedWithNothing(opts, res)) return;
	const error = (res.data as IDataObject).error as IDataObject | undefined;
	throw new NodeOperationError(this.getNode(), `Channel job ${id} failed: ${error?.message ?? 'no reason given'}`);
}

/** Poll until the job is finished or the wait runs out; either way it is read afterwards. */
async function waitForJob(this: IExecuteFunctions, id: string, maxWaitMinutes: number): Promise<void> {
	const deadline = Date.now() + maxWaitMinutes * 60_000;
	let failures = 0;
	while (Date.now() < deadline) {
		try {
			// One result keeps the answer small while only the status matters.
			const res = await request.call(this, 'GET', jobPath(id), undefined, { limit: 1 });
			failures = 0;
			if (FINISHED.includes(String((res.data as IDataObject | undefined)?.status))) return;
		} catch (error) {
			failures += 1;
			if (failures >= MAX_FAILED_POLLS) {
				throw new NodeOperationError(
					this.getNode(),
					`Lost contact while waiting for channel job ${id}: ${(error as Error).message}`,
				);
			}
		}
		await sleep(Math.max(0, Math.min(POLL_INTERVAL_MS, deadline - Date.now())));
	}
}

/** Make the job's relative poll_url usable from the next HTTP node. */
function withJobUrl(res: IDataObject): IDataObject {
	const data = res.data as IDataObject | undefined;
	if (data && typeof data.poll_url === 'string' && data.poll_url.startsWith('/')) {
		data.poll_url = `${BASE_URL}${data.poll_url}`;
	}
	return res;
}
