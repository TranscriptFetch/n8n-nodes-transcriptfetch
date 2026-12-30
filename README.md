<p align="center">
  <img src="https://raw.githubusercontent.com/TranscriptFetch/n8n-nodes-transcriptfetch/main/assets/logo.png" alt="TranscriptFetch" width="84" height="84" />
</p>

# n8n-nodes-transcriptfetch

This is an n8n community node for [TranscriptFetch](https://transcriptfetch.com?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme) - the video transcript API for AI.

**Setup guide and ready-to-import workflows: [transcriptfetch.com/docs/n8n](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme)**

Quick links: [install](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#install) · [add your API key](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#key) · [first workflow](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#run) · [templates](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#templates) · [AI agents](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#agents) · [troubleshooting](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#troubleshooting)

Ready-made workflows: [fetch a transcript](https://transcriptfetch.com/templates/n8n-fetch-youtube-transcript?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme) · [summarize a channel's latest videos](https://transcriptfetch.com/templates/n8n-summarize-youtube-channel?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme) · [chat with any video](https://transcriptfetch.com/templates/n8n-chat-with-youtube-video?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme) · [transcribe every new upload](https://transcriptfetch.com/templates/n8n-transcribe-new-videos?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme)

Fetch transcripts from **YouTube, TikTok & Instagram** - with automatic AI transcription when captions don't exist - directly inside your n8n workflows. Structured JSON output with per-segment timestamps, built for RAG, agents, and LLM pipelines.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

## Installation

Follow the [installation guide](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#install) in the TranscriptFetch n8n docs.

In short: in n8n, open the nodes panel, search for **TranscriptFetch** and click **Install node** (it is a verified community node). On a self-hosted instance you can also install it under **Settings > Community nodes** with the package name `n8n-nodes-transcriptfetch`. Then [add your API key](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#key) and [run your first workflow](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#run).

## Credentials

Sign up at [transcriptfetch.com](https://transcriptfetch.com?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme) and create an API key in the [dashboard](https://transcriptfetch.com/sign-up?next=%2Fapp&utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme). Add it as a **TranscriptFetch API** credential in n8n: [step by step](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#key).

Billing is per-credit: a successful caption fetch costs 1 credit, failed or blocked fetches are never charged, and every new account gets 50 free credits. Videos without captions are transcribed from audio automatically (short videos typically finish in about 30 seconds) and are billed once, on delivery of the finished transcript, at the audio-transcription rate (see [billing in n8n](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#billing) and [pricing](https://transcriptfetch.com/pricing?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme)).

## Trigger

**TranscriptFetch Trigger** starts a workflow when a YouTube channel, TikTok profile or Instagram account publishes a new video, and hands you the transcript in the same step, so you don't need an RSS Feed Trigger plus a separate transcript call. Setup and examples: [trigger guide](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#trigger).

- **Channel** - a YouTube `@handle`, `/channel/UC…` URL or `UC…` ID, a TikTok `@profile`, or an Instagram account URL to watch.
- **Check Every** - how often TranscriptFetch checks the channel: once a day on any plan, or every 6 hours, hour or 15 minutes on a paid plan.
- **Include Transcript** - attach each new video's transcript (on by default).
- **YouTube Tab** - watch a YouTube channel's videos, Shorts or live streams.
- **Options** - **Monitor Name** (your label; the workflow's name if empty), and **Markdown** and **Chunks** (beta, free), which add each transcript in those forms to the item while **Include Transcript** is on.

Since 0.5.0 the trigger runs on a [TranscriptFetch monitor](https://transcriptfetch.com/docs/monitors?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme): activating the workflow creates a monitor that checks the channel on TranscriptFetch's schedule and POSTs each new video to the workflow's webhook URL, signed with the monitor's secret (the trigger rejects anything unsigned). Deactivating the workflow deletes the monitor. Changing the node's settings replaces the monitor on the next activation.

**Billing.** Every check costs 1 credit, whether or not it finds a new video, and so does the first check when the workflow is activated, which records what is already on the channel so the back catalogue is not replayed. A daily check uses about 30 credits a month. A caption transcript costs 1 credit; a video without captions is transcribed from its audio at 1 credit per started 5 minutes. Brand-new YouTube uploads usually get captions a little after they go live, so the monitor waits for them before falling back to audio.

**The webhook URL must be public HTTPS.** n8n Cloud always is. A self-hosted instance needs `WEBHOOK_URL` set to a public `https://` address (a reverse proxy or a tunnel); otherwise activation fails with a message saying so. Without a public URL, run the TranscriptFetch node's **List Channel Videos** on a Schedule Trigger instead.

Each item carries an `event` field and the video metadata (`videoId`, `url`, `title`, `channel`, `duration`, `publishedAt`, `platform`, `eventId`, `monitorId`, `creditsSpent`), plus a `transcriptStatus` ([what each value means](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#transcript-status)):

| `transcriptStatus` | Meaning |
| --- | --- |
| `ok` | `text` and `segments` are populated; `source` says whether they came from `captions` or `audio` |
| `processing` | The transcript is still coming (captions not out yet, or audio transcription running). It arrives later as its own item with `event: "transcript"` and the same `videoId` |
| `unavailable` | The transcript couldn't be fetched; see `reason` and `message` |
| `skipped` | **Include Transcript** was off |

Items with `event: "video"` are new uploads, oldest first. Items with `event: "transcript"` are transcripts that finished after their video was reported.

Upgrading from 0.4.x: the trigger is now version 2. Re-add it to existing workflows; the old polling version is gone.

## Operations

Every operation with its inputs and outputs: [operations in the n8n guide](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#operations).

### Transcript

- **Get Video Transcript** - transcript for a YouTube, TikTok or Instagram video, or a direct media file URL. Options: **Language** (the caption language on YouTube and TikTok: a code such as `es`, or `original`), **Markdown** and **Chunks** (beta, free: the transcript with timed paragraphs, or split into pieces for an embedding model), **Word Timestamps** (a start time for each word, on the videos that have them), **Mode** (`auto` reads captions and transcribes the audio when there are none; `captions` never transcribes; `audio` always does), **Timestamps** (segments with `start`, `duration`, `text`, or one joined `text`), **Wait for Audio Transcription** (on by default: when the API answers with a job the node polls it, free, and returns the finished transcript; raise **Max Wait** for long videos, or turn it off to get the `job_id` and `poll_url` back immediately), and **Callback URL** (have the finished transcript POSTed to you instead).
- **Get Transcripts (Batch)** - many transcripts in one call: up to 50, or 500 on Mega and Scale. Entries without captions come back as `processing` jobs charged on delivery; re-send the batch once they have finished, or set **Mode** to `captions` to have them fail instead. Takes **Language**, **Markdown** and **Chunks** too.
- **List Channel Videos** - the latest videos of a YouTube channel, TikTok profile or Instagram account. **Cursor** pages through the listing; **Since Video ID** trims it to what is newer than a video you have already seen; each such poll costs 1 credit, whether or not it finds new videos. On YouTube, **Tab** lists videos, Shorts, live streams, playlists or podcasts, **Sort** orders by newest, popular or oldest, and **Search Within Channel** returns the channel's videos that match.
- **List Playlist Videos** - the videos of a YouTube or TikTok playlist, with **Cursor** paging.
- **Search Videos** - keyword search on YouTube, TikTok or Instagram (**Platform**), with **Cursor** paging. Every result's `url` can go straight into the transcript operations. YouTube searches can return channels or playlists (**Result Type**) and filter by **Upload Date**, **Duration** and **Captions Only Results**, with **Sort** by relevance or views. **Include Transcripts** (beta) adds each video's transcript to its result: at most 10 results, and 1 more credit per caption transcript delivered.

### Channel Transcript (beta)

The transcripts of a whole YouTube channel, or a TikTok or Instagram profile, as one background job. See [channel jobs](https://transcriptfetch.com/docs/channel-jobs?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme).

- **Start** - give a **Channel**. Options: **Max Videos**, **Since Video ID**, **Tab** and **Sort** (YouTube), **Webhook URL**, and the transcript options (**Transcript Mode**, **Transcript Timestamps**, **Transcript Language**, **Markdown**, **Chunks**). The mode is `captions` unless you pick auto, so a job never starts paid audio transcription by surprise.
- **Get** - a job's progress and one page of its results, by **Job ID** (`data.id` from Start). **Cursor** and **Results per Page** (up to 50) page through them; **Return All Results** reads every page into the one item.
- **List** - your 20 most recent jobs, without results.
- **Cancel** - stop a job. Nothing more is charged.

**Waiting.** Start and Get have **Wait for Completion** and **Max Wait (Minutes)** (10 by default). Waiting is free. If the time runs out, the node returns the unfinished job and the job keeps running: read it with **Get** later. A job that fails before any transcript arrives, for a channel that does not exist for example, fails the step. Your n8n instance's own execution timeout still applies, so for a large channel start the job in one step and read it in a later one, or use **Webhook URL**.

A job is billed as it goes: 1 credit for each listing page that has videos and 1 for each caption transcript; audio transcription in auto mode is 1 credit per started 5 minutes. Failures are free. Results stay readable for 7 days after the job ends. Free, Basic and Pro plans run 1 job of up to 1,000 videos at a time; Mega and Scale run 2 of up to 25,000.

All operations call the v2 API and return its envelope: `ok`, `request_id`, `data` and `usage` (credits spent and balance). Transcripts carry `video_id`, `url`, `platform`, `title`, `channel`, `duration`, `language`, `thumbnail_url`, `source` (`captions` or `audio`) and the text.

The node is also marked **usable as a tool**, so n8n AI Agent nodes can call it directly: [use it with an AI Agent](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#agents).

## Resources

- [TranscriptFetch n8n guide](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme)
- [Ready-to-import workflow templates](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#templates)
- [Troubleshooting](https://transcriptfetch.com/docs/n8n?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme#troubleshooting)
- [TranscriptFetch API documentation](https://transcriptfetch.com/docs?utm_source=npm&utm_medium=referral&utm_campaign=n8n-readme)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)

## License

[MIT](LICENSE.md)
