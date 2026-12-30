import type { IDataObject, INodeProperties } from 'n8n-workflow';

/**
 * The options that shape a transcript, shared by the transcript operations,
 * search with transcripts and channel jobs.
 */

type Show = { [key: string]: boolean[] };

/** Markdown and chunks (beta, free). `show` ties them to another option. */
export function transcriptOutputFields(show?: Show): INodeProperties[] {
	const when = (extra?: Show) => (show || extra ? { displayOptions: { show: { ...show, ...extra } } } : {});
	return [
		{
			displayName: 'Chunk Max Tokens',
			name: 'chunkMaxTokens',
			type: 'number',
			typeOptions: { minValue: 100, maxValue: 2000 },
			default: 500,
			description: 'Size of each chunk, while Chunks is on',
			...when({ chunks: [true] }),
		},
		{
			displayName: 'Chunk Overlap Tokens',
			name: 'chunkOverlapTokens',
			type: 'number',
			typeOptions: { minValue: 0, maxValue: 200 },
			default: 50,
			description: 'How much each chunk repeats of the one before, while Chunks is on',
			...when({ chunks: [true] }),
		},
		{
			displayName: 'Chunks',
			name: 'chunks',
			type: 'boolean',
			default: false,
			description:
				'Whether to add the transcript split into pieces sized for an embedding model or vector store (beta, free)',
			...when(),
		},
		{
			displayName: 'Markdown',
			name: 'markdown',
			type: 'boolean',
			default: false,
			description: 'Whether to add the transcript as Markdown with a title and timed paragraphs (beta, free)',
			...when(),
		},
	];
}

/** Everything inside the API's `transcripts` object, for search and channel jobs. */
export function transcriptOptionProperties(show?: Show): INodeProperties[] {
	const when = show ? { displayOptions: { show } } : {};
	return [
		...transcriptOutputFields(show),
		{
			displayName: 'Transcript Language',
			name: 'language',
			type: 'string',
			default: '',
			placeholder: 'e.g. es',
			description:
				'Caption language for YouTube and TikTok: a code such as en or es, or original. Empty returns the language spoken in each video.',
			...when,
		},
		{
			displayName: 'Transcript Mode',
			name: 'transcriptMode',
			type: 'options',
			options: [
				{
					name: 'Auto (Captions, Then Audio)',
					value: 'auto',
					description: 'Videos without captions are transcribed from audio, charged on delivery',
				},
				{ name: 'Captions Only', value: 'captions', description: 'Never starts paid audio transcription' },
			],
			default: 'captions',
			description: 'Where each transcript may come from',
			...when,
		},
		{
			displayName: 'Transcript Timestamps',
			name: 'timestamps',
			type: 'boolean',
			default: true,
			description: 'Whether each transcript carries timestamped segments as well as its text',
			...when,
		},
	];
}

export function languageField(opts: IDataObject): IDataObject {
	const language = typeof opts.language === 'string' ? opts.language.trim() : '';
	return language ? { language } : {};
}

/** The `markdown` and `chunks` request fields; nothing unless they are on. */
export function transcriptsOutput(opts: IDataObject): IDataObject {
	const out: IDataObject = {};
	if (opts.markdown === true) out.markdown = true;
	if (opts.chunks === true) {
		const size: IDataObject = {};
		if (typeof opts.chunkMaxTokens === 'number') size.max_tokens = opts.chunkMaxTokens;
		if (typeof opts.chunkOverlapTokens === 'number') size.overlap_tokens = opts.chunkOverlapTokens;
		out.chunks = Object.keys(size).length > 0 ? size : true;
	}
	return out;
}

/** The API's `transcripts` field: `true` unless an option changes it. */
export function transcriptsField(opts: IDataObject): IDataObject | boolean {
	const out: IDataObject = { ...languageField(opts), ...transcriptsOutput(opts) };
	if (opts.transcriptMode === 'auto') out.mode = 'auto';
	if (opts.timestamps === false) out.timestamps = false;
	return Object.keys(out).length > 0 ? out : true;
}
